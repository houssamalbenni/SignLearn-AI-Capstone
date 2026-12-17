import { MemoryRouter } from 'react-router-dom'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CameraSession, cameraError } from '../features/camera/session'
import { cameraConfig } from '../features/camera/config'
import { cameraBox } from '../features/camera/capture'
import { Stabilizer } from '../features/camera/stabilizer'
import { ApiError } from '../services/client'
import type { Prediction } from '../types/api'
import { RecognitionLab } from '../features/recognition/RecognitionLab'
import i18n from '../app/i18n'

it('exposes actual bounded matching progress and resets on ambiguity, expiry and class change',()=>{
 const s=new Stabilizer(cameraConfig)
 for(let i=0;i<5;i++)s.update(prediction,i*250)
 expect(s.matchingObservations).toBe(5)
 s.update({...prediction,detections:[]},1250);expect(s.matchingObservations).toBe(0)
 s.update(prediction,1500);expect(s.matchingObservations).toBe(1)
 s.expire(3000);expect(s.matchingObservations).toBe(0)
 for(let i=0;i<12;i++)s.update(prediction,3500+i*100)
 expect(s.matchingObservations).toBe(8)
 s.update({...prediction,detections:[{...prediction.detections[0]!,classId:5}]},4800)
 expect(s.matchingObservations).toBe(1)
 s.reset();expect(s.matchingObservations).toBe(0)
})
import models from './fixtures/models.json'
import { config } from '../config/env'

const prediction: Prediction={requestId:'unit-test',detectionStatus:'detected',modelId:'arabic-yolo11s-main',modelVersion:'test-only',language:'ar',image:{width:640,height:480},detections:[{classId:0,className:'ain',confidence:.9,boundingBox:[20,30,300,400]}],timingMs:{decode:1,inference:80,total:81}}
class Track extends EventTarget { stopped=false; stop=vi.fn(()=>{this.stopped=true}); getSettings=()=>({deviceId:'one'}) }
function stream() { const track=new Track(); return {track,value:{getTracks:()=>[track],getVideoTracks:()=>[track]} as unknown as MediaStream} }
function deferred<T>() {let resolve!: (value:T)=>void; const promise=new Promise<T>(yes=>resolve=yes);return{promise,resolve}}
function setup(overrides: object={}, settings={}) {
  const video=document.createElement('video')
  Object.defineProperties(video,{videoWidth:{value:640,configurable:true},videoHeight:{value:480,configurable:true},readyState:{value:4,configurable:true},currentTime:{get:()=>Date.now()/1000,configurable:true}})
  video.play=vi.fn().mockResolvedValue(undefined)
  const tracks=stream(), media=new EventTarget() as EventTarget & {getUserMedia: ReturnType<typeof vi.fn>;enumerateDevices:ReturnType<typeof vi.fn>}
  media.getUserMedia=vi.fn().mockResolvedValue(tracks.value)
  media.enumerateDevices=vi.fn().mockResolvedValue([{kind:'videoinput',deviceId:'one',label:'Test fixture camera'}])
  const predict=vi.fn().mockResolvedValue(prediction)
  const capture=vi.fn(async()=>({file:new File(['test-only'],'frame.jpg'),width:640,height:480,capturedAt:Date.now()}))
  const session=new CameraSession(video,{...cameraConfig,...settings},{media:media as unknown as MediaDevices,predict,capture,secure:()=>true,hidden:()=>false,now:()=>Date.now(),...overrides})
  return{session,media,tracks,predict,capture,video}
}
beforeEach(()=>{vi.useFakeTimers();vi.setSystemTime(1000000)})

describe('research-derived consecutive stabilization',()=> {
  it('needs eight consecutive agreeing observations and resets on a gap',()=> {
    const s=new Stabilizer(cameraConfig)
    for(let i=0;i<7;i++) {s.update(prediction,i*250);expect(s.stable).toBeNull()}
    s.update(prediction,1750);expect(s.stable?.classId).toBe(0)
    s.update({...prediction,detectionStatus:'no_detection',detections:[]},2000);expect(s.stable).toBeNull()
    s.update(prediction,2250);expect(s.reason).toBe('confirming')
  })
  it('does not hide fluctuations, low confidence, multiple objects or abrupt box changes',()=> {
    const s=new Stabilizer({...cameraConfig,holdFrames:2})
    s.update(prediction,0);s.update(prediction,250);expect(s.stable).not.toBeNull()
    s.update({...prediction,detections:[{...prediction.detections[0]!,classId:11,className:'haa'}]},500);expect(s.stable).toBeNull()
    s.update({...prediction,detections:[{...prediction.detections[0]!,confidence:.39}]},750);expect(s.reason).toBe('low')
    s.update({...prediction,detections:[...prediction.detections,...prediction.detections]},1000);expect(s.reason).toBe('ambiguous')
    s.update(prediction,1250);s.update({...prediction,detections:[{...prediction.detections[0]!,boundingBox:[400,30,600,200]}]},1500);expect(s.stable).toBeNull()
  })
  it('expires a stable label and does not join observations across stale intervals',()=> {
    const s=new Stabilizer({...cameraConfig,holdFrames:2})
    s.update(prediction,0);s.update(prediction,250);s.expire(1750)
    expect(s.stable).toBeNull();expect(s.reason).toBe('expired')
    s.update(prediction,1800);expect(s.stable).toBeNull()
  })
  it('mirrors physical coordinates without reversing the text or model input',()=> {
    expect(cameraBox([100,50,300,150],400,200,false)).toEqual({left:25,top:25,width:50,height:50})
    expect(cameraBox([0,20,100,100],400,200,true)).toEqual({left:75,top:10,width:25,height:40})
  })
})

describe('camera lifecycle with mocked devices only',()=> {
  it('does not request permission until start; video only; stops every track',async()=> {
    const h=setup();expect(h.media.getUserMedia).not.toHaveBeenCalled()
    await h.session.start();expect(h.media.getUserMedia.mock.calls[0]?.[0].audio).toBe(false)
    expect(h.session.snapshot().active).toBe(true)
    h.session.stop();expect(h.tracks.track.stop).toHaveBeenCalled();expect(h.video.srcObject).toBeNull();h.session.dispose()
  })
  it('does not enumerate hardware on device-change events before consent',async()=> {
    const h=setup();h.media.dispatchEvent(new Event('devicechange'));await vi.advanceTimersByTimeAsync(1)
    expect(h.media.enumerateDevices).not.toHaveBeenCalled();h.session.dispose()
  })
  it.each([['NotAllowedError','camera_denied'],['NotFoundError','camera_missing'],['NotReadableError','camera_busy'],['OverconstrainedError','camera_constraint']])('handles %s',async(name,code)=> {
    const h=setup();h.media.getUserMedia.mockRejectedValue(new DOMException('private driver detail',name))
    await h.session.start();expect(h.session.snapshot().error?.code).toBe(code);h.session.dispose()
  })
  it('guards insecure and unsupported contexts before requesting permission',async()=> {
    const h=setup({secure:()=>false});await h.session.start();expect(h.media.getUserMedia).not.toHaveBeenCalled();expect(h.session.snapshot().error?.code).toBe('camera_insecure');h.session.dispose()
    const other=setup({media:undefined});await other.session.start();expect(other.session.snapshot().error?.code).toBe('camera_unsupported');other.session.dispose()
  })
  it('refuses non-local API hosts before permission or frame capture',async()=> {
    const original=config.apiBase,h=setup()
    try {config.apiBase='https://external.example';await h.session.start();expect(h.media.getUserMedia).not.toHaveBeenCalled();expect(h.session.snapshot().error?.code).toBe('camera_local_only')}
    finally {config.apiBase=original;h.session.dispose()}
  })
  it('stops a late permission grant after dispose',async()=> {
    const h=setup(), pending=deferred<MediaStream>();h.media.getUserMedia.mockReturnValue(pending.promise)
    const opening=h.session.start();h.session.dispose();pending.resolve(h.tracks.value);await opening
    expect(h.tracks.track.stop).toHaveBeenCalled();expect(h.video.srcObject).toBeNull()
  })
  it('bounds ignored permission prompts and stops a later stream',async()=> {
    const h=setup(), pending=deferred<MediaStream>();h.media.getUserMedia.mockReturnValue(pending.promise)
    const opening=h.session.start();await vi.advanceTimersByTimeAsync(30001)
    expect(h.session.snapshot().error?.code).toBe('camera_permission_timeout')
    pending.resolve(h.tracks.value);await opening;expect(h.tracks.track.stop).toHaveBeenCalled();h.session.dispose()
  })
  it('switches cameras and releases the previous stream',async()=> {
    const h=setup(), next=stream();await h.session.start();h.media.getUserMedia.mockResolvedValue(next.value)
    await h.session.select('two');expect(h.tracks.track.stop).toHaveBeenCalled();expect(h.media.getUserMedia.mock.calls[1]?.[0].video.deviceId.exact).toBe('two');h.session.dispose();expect(next.track.stop).toHaveBeenCalled()
  })
  it('front/rear selection is independent from the mirror toggle',async()=> {
    const h=setup();await h.session.start();h.session.mirror();const next=stream();h.media.getUserMedia.mockResolvedValue(next.value)
    await h.session.switchFacing();expect(h.media.getUserMedia.mock.calls[1]?.[0].video.facingMode.exact).toBe('environment');h.session.dispose()
  })
  it('does not invalidate startup when initial metadata fires resize',async()=> {
    const h=setup();h.video.play=vi.fn(async()=>{h.video.dispatchEvent(new Event('resize'))})
    await h.session.start();expect(h.session.snapshot().status).toBe('active');h.session.dispose()
  })
  it('pause/resume, hidden tab and disconnect clear observations',async()=> {
    let hidden=false
    const h=setup({hidden:()=>hidden});await h.session.start();await vi.advanceTimersByTimeAsync(600)
    const count=h.predict.mock.calls.length;h.session.pause();await vi.advanceTimersByTimeAsync(1000);expect(h.predict).toHaveBeenCalledTimes(count)
    h.session.resume();await vi.advanceTimersByTimeAsync(600);expect(h.predict.mock.calls.length).toBeGreaterThan(count)
    hidden=true;document.dispatchEvent(new Event('visibilitychange'));expect(h.session.snapshot().status).toBe('hidden');expect(h.session.snapshot().raw).toBeNull()
    hidden=false;document.dispatchEvent(new Event('visibilitychange'));expect(h.session.snapshot().status).toBe('hidden')
    h.tracks.track.dispatchEvent(new Event('ended'));expect(h.session.snapshot().error?.code).toBe('camera_disconnected');h.session.dispose()
  })
})

describe('single-flight frame transport',()=> {
  it('keeps elapsed time valid after changing model while paused and resuming',async()=>{
    const h=setup();await h.session.start();await vi.advanceTimersByTimeAsync(500)
    h.session.pause();h.session.selectModel('arabic-yolo11s-main')
    await vi.advanceTimersByTimeAsync(1000)
    expect(h.session.snapshot().metrics.elapsedMs).toBeGreaterThanOrEqual(500)
    h.session.resume();expect(h.session.snapshot().metrics.elapsedMs).toBeGreaterThanOrEqual(1000)
    await vi.advanceTimersByTimeAsync(1000);h.session.pause()
    expect(h.session.snapshot().metrics.elapsedMs).toBeGreaterThanOrEqual(2000)
    expect(h.session.snapshot().metrics.inferenceFps).toBeLessThanOrEqual(15)
    h.session.dispose()
  })
  it('preserves a pending consented camera startup when model or sampling changes',async()=>{
    const pending=deferred<MediaStream>(),h=setup()
    h.media.getUserMedia.mockReturnValue(pending.promise)
    const starting=h.session.start()
    expect(h.session.snapshot().status).toBe('starting')
    h.session.selectModel('arabic-yolo11s-main');h.session.setSampling(6)
    pending.resolve(h.tracks.value);await starting;await vi.advanceTimersByTimeAsync(500)
    expect(h.media.getUserMedia).toHaveBeenCalledTimes(1)
    expect(h.session.snapshot().status).toBe('active')
    expect(h.tracks.track.stop).not.toHaveBeenCalled()
    expect(h.session.snapshot().metrics.succeeded).toBeGreaterThan(0)
    h.session.dispose();expect(h.tracks.track.stop).toHaveBeenCalled()
  })
  it('switches models during a pending request without overlapping or reusing old state',async()=> {
    const pending=deferred<Prediction>(),predict=vi.fn<(file:File,frame:number,signal:AbortSignal)=>Promise<Prediction>>().mockReturnValue(pending.promise),h=setup({predict})
    await h.session.start();await vi.advanceTimersByTimeAsync(1)
    const signal=predict.mock.calls[0]?.[2] as AbortSignal
    h.session.selectModel('arabic-yolo11s-main')
    expect(signal.aborted).toBe(true)
    expect(h.session.snapshot().raw).toBeNull()
    expect(h.session.snapshot().stable).toBeNull()
    expect(h.session.snapshot().matchingObservations).toBe(0)
    expect(h.session.snapshot().metrics.succeeded).toBe(0)
    await vi.advanceTimersByTimeAsync(1000);expect(predict).toHaveBeenCalledTimes(1)
    pending.resolve(prediction);await vi.advanceTimersByTimeAsync(10)
    expect(h.session.snapshot().raw).toBeNull()
    h.session.dispose()
  })
  it('repeated model changes preserve consent, reset metrics and keep tracks until explicit stop',async()=> {
    const h=setup();await h.session.start();await vi.advanceTimersByTimeAsync(600)
    for(let n=0;n<20;n++){
      h.session.selectModel(n%2?'arabic-yolov8n':'arabic-yolo11s-main')
      expect(h.session.snapshot().raw).toBeNull();expect(h.session.snapshot().matchingObservations).toBe(0)
      expect(h.session.snapshot().samples).toEqual([]);expect(h.session.snapshot().metrics.succeeded).toBe(0)
    }
    expect(h.media.getUserMedia).toHaveBeenCalledTimes(1)
    h.session.dispose();expect(h.tracks.track.stop).toHaveBeenCalled()
  })
  it('does not overlap pending inference, cancels and discards stale responses',async()=> {
    const pending=deferred<Prediction>(), h=setup({predict:vi.fn(()=>pending.promise)})
    await h.session.start();await vi.advanceTimersByTimeAsync(1000);expect(h.session.snapshot().metrics.captured).toBe(1)
    h.session.pause();pending.resolve(prediction);await vi.advanceTimersByTimeAsync(10)
    expect(h.session.snapshot().raw).toBeNull();expect(h.session.snapshot().metrics.inFlight).toBe(false);h.session.dispose()
  })
  it('uses current source timestamps rather than resending a frozen frame',async()=> {
    const h=setup();Object.defineProperty(h.video,'currentTime',{value:1});await h.session.start();await vi.advanceTimersByTimeAsync(1500)
    expect(h.predict).toHaveBeenCalledTimes(1);expect(h.session.snapshot().metrics.skipped).toBeGreaterThan(0);h.session.dispose()
  })
  it('pauses with recovery guidance when no new source frame arrives for five seconds',async()=> {
    const h=setup();Object.defineProperty(h.video,'currentTime',{value:1});await h.session.start();await vi.advanceTimersByTimeAsync(6000)
    expect(h.predict).toHaveBeenCalledTimes(1);expect(h.session.snapshot().status).toBe('paused');expect(h.session.snapshot().error?.code).toBe('camera_not_ready');h.session.dispose()
  })
  it('profiles are isolated per session and adaptive still has a single flight',async()=> {
    const first=setup(),second=setup();first.session.setSampling(15);expect(first.session.profile()).toBe(15);expect(second.session.profile()).toBe(10)
    first.session.setSampling(0);await first.session.start();await vi.advanceTimersByTimeAsync(500);expect(first.session.snapshot().metrics.succeeded).toBeGreaterThan(0);first.session.dispose();second.session.dispose()
  })
  it('does not resend a presented frame when the media clock advances',async()=> {
    const h=setup();let callback:VideoFrameRequestCallback | undefined
    h.video.requestVideoFrameCallback=vi.fn(value=>{callback=value;return 1});h.video.cancelVideoFrameCallback=vi.fn()
    await h.session.start();callback!(Date.now(),{mediaTime:1,presentedFrames:1} as VideoFrameCallbackMetadata)
    await vi.advanceTimersByTimeAsync(1000);expect(h.predict).toHaveBeenCalledTimes(1)
    callback!(Date.now(),{mediaTime:2,presentedFrames:2} as VideoFrameCallbackMetadata)
    await vi.advanceTimersByTimeAsync(300);expect(h.predict).toHaveBeenCalledTimes(2);h.session.dispose()
  })
  it('honors 429 Retry-After, recovers with a fresh frame and bounds repeated failure',async()=> {
    const h=setup();h.predict.mockRejectedValueOnce(new ApiError('capacity_exhausted',429,3000))
    await h.session.start();await vi.advanceTimersByTimeAsync(1000);expect(h.predict).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2100);expect(h.predict.mock.calls.length).toBeGreaterThan(1);expect(h.session.snapshot().metrics.overload).toBe(1);h.session.dispose()
    const offline=setup({predict:vi.fn().mockRejectedValue(new ApiError('backend_unavailable'))});await offline.session.start();await vi.advanceTimersByTimeAsync(10000)
    expect(offline.session.snapshot().status).toBe('paused');expect(offline.session.snapshot().metrics.failed).toBe(3);offline.session.dispose()
  })
  it.each([408,413,415,422,503,504])('handles HTTP %s without an infinite loop',async status=> {
    const h=setup({predict:vi.fn().mockRejectedValue(new ApiError('test_error',status))});await h.session.start();await vi.advanceTimersByTimeAsync(12000)
    expect(h.session.snapshot().status).toBe('paused');expect(h.session.snapshot().metrics.failed).toBeLessThanOrEqual(3);h.session.dispose()
  })
  it('expires raw boxes while waiting on a later slow response',async()=> {
    const h=setup(), pending=deferred<Prediction>();h.predict.mockResolvedValueOnce(prediction).mockReturnValue(pending.promise)
    await h.session.start();await vi.advanceTimersByTimeAsync(2000);expect(h.session.snapshot().raw).toBeNull();expect(h.session.snapshot().reason).toBe('expired')
    h.session.stop();pending.resolve(prediction);await vi.advanceTimersByTimeAsync(1);h.session.dispose()
  })
})

it('component switches modes without auto-starting a camera or leaking late tracks',async()=> {
  vi.useRealTimers();await i18n.changeLanguage('en')
  const pending=deferred<MediaStream>(), tracks=stream()
  const media={getUserMedia:vi.fn(()=>pending.promise),enumerateDevices:vi.fn().mockResolvedValue([]),addEventListener:vi.fn(),removeEventListener:vi.fn()}
  Object.defineProperty(navigator,'mediaDevices',{value:media,configurable:true})
  Object.defineProperty(window,'isSecureContext',{value:true,configurable:true})
  const client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}})
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>new Response(JSON.stringify(url.endsWith('/models')?models:{status:'ready',device:'cpu'}))))
  const view=render(<QueryClientProvider client={client}><MemoryRouter><RecognitionLab/></MemoryRouter></QueryClientProvider>)
  fireEvent.click(screen.getByRole('button',{name:'Live camera'}));expect(media.getUserMedia).not.toHaveBeenCalled()
  await waitFor(()=>expect(screen.getByRole('button',{name:'Start camera'})).toBeEnabled())
  fireEvent.click(await screen.findByRole('button',{name:'Start camera'}))
  await waitFor(()=>expect(media.getUserMedia).toHaveBeenCalledTimes(1))
  fireEvent.click(screen.getByRole('button',{name:'Image upload'}))
  await act(async()=>{pending.resolve(tracks.value);await pending.promise})
  expect(tracks.track.stop).toHaveBeenCalled();view.unmount()
})

it('sanitizes unknown device errors',()=>expect(cameraError(new Error('private camera detail')).code).toBe('camera_error'))
