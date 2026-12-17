import type { ModelsResponse, ClassesResponse, HealthResponse, ReadyResponse, Prediction } from '../types/api'
import { request, ApiError } from './client'
export const api = {
  models: (signal?: AbortSignal) => request<ModelsResponse>('/api/v1/models', {}, signal),
  classes: (signal?: AbortSignal) => request<ClassesResponse>('/api/v1/classes', {}, signal),
  health: (signal?: AbortSignal) => request<HealthResponse>('/api/v1/health', {}, signal),
  ready: (signal?: AbortSignal, modelId?:string) => request<ReadyResponse>('/api/v1/ready'+(modelId===undefined?'':'?modelId='+encodeURIComponent(modelId)), {}, signal),
}
export function validatePrediction(value: Prediction): Prediction {
  if (!value || !value.image || !Array.isArray(value.detections) || !['detected', 'no_detection'].includes(value.detectionStatus) ||
      !Number.isInteger(value.image.width) || !Number.isInteger(value.image.height) || value.image.width <= 0 || value.image.height <= 0 ||
      !value.timingMs || !Object.values(value.timingMs).every(v => Number.isFinite(v) && v >= 0) ||
      (value.detectionStatus === 'detected') !== Boolean(value.detections.length)) throw new ApiError('invalid_response')
  for (const detection of value.detections) {
    const b = detection.boundingBox
    if (!Number.isInteger(detection.classId) || detection.classId < 0 || typeof detection.className !== 'string' ||
        !Number.isFinite(detection.confidence) || detection.confidence < 0 || detection.confidence > 1 || !Array.isArray(b) || b.length !== 4 ||
        !b.every(Number.isFinite) || !(0 <= b[0] && b[0] <= b[2] && b[2] <= value.image.width && 0 <= b[1] && b[1] <= b[3] && b[3] <= value.image.height)) throw new ApiError('invalid_response')
  }
  return value
}
export async function predictImage(file: File, frameId: number, signal: AbortSignal, modelId = 'arabic-yolo11s-main', imageSize = 416, purpose = 'upload'): Promise<Prediction> {
  const data = new FormData()
  const english=modelId==='english-asl-yolov8n',language=english?'en':'ar'
  data.append('file', file); data.append('language', language); data.append('modelId', modelId); data.append('imageSize',String(english?320:imageSize));data.append('purpose',purpose); data.append('frameId', String(frameId))
  const result=validatePrediction(await request<Prediction>('/api/v1/predict', { method: 'POST', body: data, redirect: 'error' }, signal))
  if(result.modelId!==modelId)throw new ApiError('model_mismatch')
  if(result.language!==language)throw new ApiError('model_mismatch')
  if(english&&result.detections.some(d=>'ABCDEFGHIKLMNOPQRSTUVWXY'[d.classId]!==d.className))throw new ApiError('model_mismatch')
  return result
}
