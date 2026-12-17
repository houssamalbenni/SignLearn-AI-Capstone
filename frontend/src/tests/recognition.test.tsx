import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useRecognition } from '../features/recognition/useRecognition'
import { boxPercent, checkDimensions, headerDimensions, prepareImage } from '../features/recognition/image'
import { ApiError, request, retryAfter } from '../services/client'
import { validatePrediction, predictImage } from '../services/api'
import type { Prediction } from '../types/api'
import source from './fixtures/prediction.json'

const result = source as Prediction
const file = new File(['image'], 'hand.jpg', { type: 'image/jpeg' })
const prepared = { file, url: 'blob:test', width: 640, height: 541 }
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (error: unknown) => void; const promise = new Promise<T>((yes,no) => { resolve=yes; reject=no }); return { promise, resolve, reject } }
function setup(predictor = vi.fn().mockResolvedValue(result)) {
  URL.revokeObjectURL = vi.fn()
  return { ...renderHook(() => useRecognition(predictor, async () => prepared)), predictor }
}

describe('image validation and response geometry', () => {
  it('scales xyxy without letterbox offsets at different sizes', () => {
    expect(boxPercent([100,50,300,150],400,200)).toEqual({ left:25,top:25,width:50,height:50 })
    expect(boxPercent([100,50,300,150],400,200).width/100*300).toBe(150)
  })
  it('rejects corrupt content, over-limit dimensions and pixels', () => {
    expect(() => headerDimensions(new ArrayBuffer(24))).toThrow('invalid_image')
    expect(() => checkDimensions(4097,1)).toThrow('image_dimensions')
    expect(() => checkDimensions(2001,2000)).toThrow('image_dimensions')
    expect(() => checkDimensions(0,1)).toThrow('image_dimensions')
  })
  it('reads real PNG header dimensions before decoding', () => {
    const buffer=new ArrayBuffer(24), v=new DataView(buffer)
    v.setUint32(0,0x89504e47);v.setUint32(4,0x0d0a1a0a);v.setUint32(16,640);v.setUint32(20,480)
    expect(headerDimensions(buffer)).toEqual({width:640,height:480})
  })
  it('rejects an oversized file without attempting a decoder', async () => {
    await expect(prepareImage(new File([new Uint8Array(2097153)],'large.png'))).rejects.toMatchObject({ code:'upload_too_large' })
  })
  it('validates multiple detections and empty results, rejects no_hand and bad boxes', () => {
    expect(validatePrediction({...result,detections:[...result.detections,...result.detections]}).detections).toHaveLength(2)
    expect(validatePrediction({...result,detectionStatus:'no_detection',detections:[]}).detections).toEqual([])
    expect(() => validatePrediction({...result,detectionStatus:'no_hand'} as unknown as Prediction)).toThrow('invalid_response')
    expect(() => validatePrediction({...result,detections:[{classId:0,className:'ain',confidence:2,boundingBox:[0,0,9999,5]}]})).toThrow('invalid_response')
  })
})

describe('recognition state (test doubles, not AI validation)', () => {
  it('aborts a pending upload on model change, clears output and ignores its late response',async()=>{
    const pending=deferred<Prediction>(),predict=vi.fn<(file:File,frame:number,signal:AbortSignal)=>Promise<Prediction>>().mockReturnValue(pending.promise)
    const hook=renderHook(({model})=>useRecognition(predict,async()=>prepared,model),{initialProps:{model:'arabic-yolo11s-main'}})
    await act(()=>hook.result.current.select(file))
    let completion!:Promise<void>
    act(()=>{completion=hook.result.current.submit()})
    const signal=predict.mock.calls[0]?.[2] as AbortSignal
    hook.rerender({model:'arabic-yolov8n'})
    expect(signal.aborted).toBe(true);expect(hook.result.current.pending).toBe(false)
    await act(async()=>{pending.resolve(result);await completion})
    expect(hook.result.current.result).toBeNull();expect(hook.result.current.retrySeconds).toBeGreaterThan(0)
    hook.unmount()
  })
  it('stores real response shape temporarily and revokes URL on unmount', async () => {
    const hook=setup()
    await act(() => hook.result.current.select(file))
    await act(() => hook.result.current.submit())
    expect(hook.result.current.result?.detections[0]?.className).toBe('ain')
    hook.unmount()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test')
  })
  it('prevents duplicate submissions immediately', async () => {
    const pending=deferred<Prediction>(), predictor=vi.fn(() => pending.promise), hook=setup(predictor)
    await act(() => hook.result.current.select(file))
    let completion!: Promise<void>
    act(() => { completion=hook.result.current.submit(); void hook.result.current.submit() })
    expect(predictor).toHaveBeenCalledTimes(1)
    await act(async () => { pending.resolve(result); await completion })
  })
  it('cancels and ignores a late response', async () => {
    const pending=deferred<Prediction>(), hook=setup(vi.fn(() => pending.promise))
    await act(() => hook.result.current.select(file))
    let completion!: Promise<void>
    act(() => { completion=hook.result.current.submit() })
    act(() => hook.result.current.cancel())
    await act(async () => { pending.resolve(result); await completion })
    expect(hook.result.current.result).toBeNull()
    expect(hook.result.current.error?.code).toBe('cancelled')
  })
  it('does not show stale results after reset', async () => {
    const pending=deferred<Prediction>(), hook=setup(vi.fn(() => pending.promise))
    await act(() => hook.result.current.select(file))
    let completion!: Promise<void>
    act(() => { completion=hook.result.current.submit() })
    act(() => hook.result.current.reset())
    await act(async () => { pending.resolve(result); await completion })
    expect(hook.result.current.result).toBeNull()
    expect(hook.result.current.image).toBeNull()
  })
  it('rejects response dimension mismatch instead of misaligning boxes', async () => {
    const hook=setup(vi.fn().mockResolvedValue({...result,image:{width:1,height:1}}))
    await act(() => hook.result.current.select(file)); await act(() => hook.result.current.submit())
    expect(hook.result.current.error?.code).toBe('image_mismatch')
  })
  it('respects Retry-After and never automatically retries', async () => {
    const hook=setup(vi.fn().mockRejectedValue(new ApiError('capacity_exhausted',429,5000)))
    await act(() => hook.result.current.select(file)); await act(() => hook.result.current.submit()); await act(() => hook.result.current.submit())
    expect(hook.predictor).toHaveBeenCalledTimes(1)
    expect(hook.result.current.retrySeconds).toBeGreaterThan(0)
  })
  it('cleans a preview prepared after a newer selection', async () => {
    const pending=deferred<typeof prepared>()
    URL.revokeObjectURL=vi.fn()
    const prep=vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValueOnce({...prepared,url:'blob:new'})
    const hook=renderHook(() => useRecognition(vi.fn(),prep))
    let first!: Promise<void>
    act(() => { first=hook.result.current.select(file) })
    await act(() => hook.result.current.select(file))
    await act(async () => { pending.resolve(prepared); await first })
    expect(hook.result.current.image?.url).toBe('blob:new')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test')
  })
})

describe('HTTP client', () => {
  it.each([400,408,413,415,422,429,503,504])('preserves sanitized HTTP %s', async status => {
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify({error:{code:'server_error'}}),{status,headers:{'Retry-After':'2'}})))
    await expect(request('/test')).rejects.toMatchObject({status,retryAfterMs:2000})
  })
  it('reports backend unavailable', async () => {
    vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new TypeError('network')))
    await expect(request('/test')).rejects.toMatchObject({code:'backend_unavailable'})
  })
  it('retains status, correlation and timing while sanitizing malformed JSON', async () => {
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('not json',{status:200,headers:{'X-Request-Id':'test-correlation'}})))
    await expect(request('/test')).rejects.toMatchObject({code:'invalid_response',status:200,requestId:'test-correlation',durationMs:expect.any(Number)})
  })
  it('supports external request cancellation', async () => {
    vi.stubGlobal('fetch',vi.fn((_url,opts:RequestInit) => new Promise((_resolve,reject) => opts.signal?.addEventListener('abort',() => reject(new DOMException('cancel','AbortError'))))))
    const controller=new AbortController(), pending=request('/test',{},controller.signal)
    controller.abort()
    await expect(pending).rejects.toMatchObject({code:'cancelled'})
  })
  it('distinguishes request timeout', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch',vi.fn((_url,opts:RequestInit) => new Promise((_resolve,reject) => opts.signal?.addEventListener('abort',() => reject(new DOMException('timeout','AbortError'))))))
    const outcome=request('/test').catch(error => error as ApiError)
    await vi.advanceTimersByTimeAsync(15001)
    expect(await outcome).toMatchObject({code:'timeout'})
  })
  it('sends original file as multipart without manual Content-Type', async () => {
    const mocked=vi.fn().mockResolvedValue(new Response(JSON.stringify(result)))
    vi.stubGlobal('fetch',mocked)
    await predictImage(file,1,new AbortController().signal)
    const options=mocked.mock.calls[0]?.[1] as RequestInit
    expect(options.body).toBeInstanceOf(FormData)
    expect(options.headers).toBeUndefined()
    expect(options.cache).toBe('no-store')
    expect(options.redirect).toBe('error')
  })
  it('accepts Retry-After date values', () => { expect(retryAfter('3',100)).toBe(3000); expect(retryAfter('invalid')).toBe(0) })
})
