function number(value: string | undefined, fallback: number, min: number, max: number) {
  const parsed = value === undefined ? fallback : Number(value)
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) throw new Error('Invalid webcam configuration')
  return parsed
}
export const cameraConfig = {
  maxFps: number(import.meta.env.VITE_CAMERA_MAX_FPS, 10, 0, 15),
  maxSide: number(import.meta.env.VITE_CAMERA_MAX_SIDE, 640, 160, 1280),
  quality: .8,
  minConfidence: number(import.meta.env.VITE_CAMERA_MIN_CONFIDENCE, .4, 0, 1),
  holdFrames: Math.round(number(import.meta.env.VITE_CAMERA_HOLD_FRAMES, 8, 2, 30)),
  expiryMs: number(import.meta.env.VITE_CAMERA_EXPIRY_MS, 1500, 500, 10000),
  minIou: .3, failureLimit: 3, maxBackoffMs: 8000,
}
export type CameraConfig = typeof cameraConfig

export function defaultSampling(modelId:string){return import.meta.env.VITE_CAMERA_MAX_FPS!==undefined?cameraConfig.maxFps:modelId==='arabic-yolov8n'?10:modelId==='arabic-yolo11s-main'?6:4}
