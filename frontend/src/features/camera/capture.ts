import { config } from '../../config/env'
import { ApiError } from '../../services/client'
import { boxPercent } from '../recognition/image'
export interface Frame { file: File; width: number; height: number; capturedAt: number }
export async function captureFrame(video: HTMLVideoElement, maxSide: number, quality: number): Promise<Frame> {
  const capturedAt=performance.now(), w=video.videoWidth, h=video.videoHeight
  if(!w || !h || video.readyState<2) throw new ApiError('camera_not_ready')
  const scale=Math.min(1,maxSide/Math.max(w,h))
  const width=Math.max(1,Math.round(w*scale)), height=Math.max(1,Math.round(h*scale))
  if(width>config.maxSide || height>config.maxSide || width*height>config.maxPixels) throw new ApiError('image_dimensions')
  const canvas=document.createElement('canvas'); canvas.width=width; canvas.height=height
  const context=canvas.getContext('2d')
  if(!context) throw new ApiError('camera_unsupported')
  context.drawImage(video,0,0,width,height) // Never mirror model input.
  const blob=await new Promise<Blob>((resolve,reject) => canvas.toBlob(value => value ? resolve(value) : reject(new ApiError('camera_capture')), 'image/jpeg',quality))
  canvas.width=0; canvas.height=0
  if(blob.size>config.maxBytes) throw new ApiError('upload_too_large',413)
  return {file:new File([blob],'frame.jpg',{type:'image/jpeg'}),width,height,capturedAt}
}
export function cameraBox(box: [number,number,number,number],width: number,height: number,mirror: boolean) {
  return boxPercent(mirror ? [width-box[2],box[1],width-box[0],box[3]] : box,width,height)
}
