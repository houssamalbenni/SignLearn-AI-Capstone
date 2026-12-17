import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../services/client'
import { predictImage } from '../../services/api'
import type { Prediction } from '../../types/api'
import { prepareImage } from './image'
import type { PreparedImage } from './image'
interface State { image: PreparedImage | null; result: Prediction | null; error: ApiError | null; pending: boolean; preparing: boolean; retryUntil: number }
export function useRecognition(predictor = predictImage, preparer = prepareImage, modelId='arabic-yolo11s-main') {
  const [state, setState] = useState<State>({ image: null, result: null, error: null, pending: false, preparing: false, retryUntil: 0 })
  const [now, setNow] = useState(Date.now)
  const sequence = useRef(0)
  const controller = useRef<AbortController | null>(null)
  const image = useRef<PreparedImage | null>(null)
  const preparing = useRef(false)
  const cooldown = useRef(0)
  const clearImage = useCallback(() => { if (image.current) URL.revokeObjectURL(image.current.url); image.current = null }, [])
  useEffect(() => () => { sequence.current++; controller.current?.abort(); clearImage() }, [clearImage])
  useEffect(() => { if (!state.retryUntil) return; const timer = setInterval(() => { setNow(Date.now()); if (Date.now() >= state.retryUntil) clearInterval(timer) }, 200); return () => clearInterval(timer) }, [state.retryUntil])
  const select = useCallback(async (file: File) => {
    const id = ++sequence.current
    controller.current?.abort(); controller.current = null; clearImage(); preparing.current = true
    setState(s => ({ ...s, image: null, result: null, error: null, pending: false, preparing: true }))
    try {
      const prepared = await preparer(file)
      if (id !== sequence.current) { URL.revokeObjectURL(prepared.url); return }
      image.current = prepared
      setState(s => ({ ...s, image: prepared, preparing: false }))
    } catch (error) { if (id === sequence.current) setState(s => ({ ...s, preparing: false, error: error instanceof ApiError ? error : new ApiError('invalid_image') })) }
    finally { if (id === sequence.current) preparing.current = false }
  }, [clearImage, preparer])
  const submit = useCallback(async () => {
    if (controller.current || preparing.current || !image.current || Date.now() < cooldown.current) return
    const current = image.current
    const id = ++sequence.current
    const active = new AbortController(); controller.current = active
    setState(s => ({ ...s, pending: true, result: null, error: null }))
    try {
      const result = await predictor(current.file, id, active.signal,modelId)
      if (id !== sequence.current) return
      if (result.image.width !== current.width || result.image.height !== current.height) throw new ApiError('image_mismatch')
      setState(s => ({ ...s, result }))
    } catch (error) {
      if (id !== sequence.current) return
      const problem = error instanceof ApiError ? error : new ApiError('backend_unavailable')
      if (problem.status === 429) { cooldown.current = Date.now() + (problem.retryAfterMs || 1000); setNow(Date.now()) }
      setState(s => ({ ...s, error: problem, retryUntil: cooldown.current }))
    } finally { if (id === sequence.current) { controller.current = null; setState(s => ({ ...s, pending: false })) } }
  }, [predictor,modelId])
  const previousModel=useRef(modelId)
  useEffect(()=>{if(previousModel.current===modelId)return;previousModel.current=modelId;sequence.current++;controller.current?.abort();controller.current=null;preparing.current=false;cooldown.current=Date.now()+2000;setNow(Date.now());setState(s=>({...s,result:null,error:null,pending:false,preparing:false,retryUntil:cooldown.current}))},[modelId])
  const cancel = useCallback(() => { sequence.current++; controller.current?.abort(); controller.current = null; preparing.current = false; setState(s => ({ ...s, pending: false, preparing: false, error: new ApiError('cancelled') })) }, [])
  const reset = useCallback(() => { sequence.current++; controller.current?.abort(); controller.current = null; preparing.current = false; clearImage(); setState(s => ({ image: null, result: null, error: null, pending: false, preparing: false, retryUntil: s.retryUntil })) }, [clearImage])
  return { ...state, retrySeconds: Math.max(0, Math.ceil((state.retryUntil - now) / 1000)), select, submit, cancel, reset }
}
