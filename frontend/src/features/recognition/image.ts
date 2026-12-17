import { config } from '../../config/env'
import { ApiError } from '../../services/client'
export interface PreparedImage { file: File; url: string; width: number; height: number }
export function headerDimensions(buffer: ArrayBuffer): { width: number; height: number } {
  const v = new DataView(buffer)
  if (v.byteLength >= 24 && v.getUint32(0) === 0x89504e47 && v.getUint32(4) === 0x0d0a1a0a) return { width: v.getUint32(16), height: v.getUint32(20) }
  if (v.byteLength >= 4 && v.getUint16(0) === 0xffd8) {
    let offset = 2
    while (offset + 4 < v.byteLength) {
      if (v.getUint8(offset++) !== 0xff) continue
      const marker = v.getUint8(offset++)
      if (marker === 0xff) { offset--; continue }
      if (marker === 0xda || marker === 0xd9) break
      const length = v.getUint16(offset)
      if (length < 2 || offset + length > v.byteLength) break
      if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker) && length >= 7) return { height: v.getUint16(offset + 3), width: v.getUint16(offset + 5) }
      offset += length
    }
  }
  throw new ApiError('invalid_image')
}
export function checkDimensions(width: number, height: number): void {
  if (width <= 0 || height <= 0 || width > config.maxSide || height > config.maxSide || width * height > config.maxPixels) throw new ApiError('image_dimensions', 422)
}
export async function prepareImage(file: File): Promise<PreparedImage> {
  if (!file.size) throw new ApiError('invalid_image')
  if (file.size > config.maxBytes) throw new ApiError('upload_too_large', 413)
  const dimensions = headerDimensions(await file.arrayBuffer())
  checkDimensions(dimensions.width, dimensions.height)
  let bitmap: ImageBitmap | undefined
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    checkDimensions(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width; canvas.height = bitmap.height
    const context = canvas.getContext('2d')
    if (!context) throw new ApiError('invalid_image')
    context.drawImage(bitmap, 0, 0)
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new ApiError('invalid_image')), 'image/png'))
    return { file, url: URL.createObjectURL(blob), width: bitmap.width, height: bitmap.height }
  } catch (error) { if (error instanceof ApiError) throw error; throw new ApiError('invalid_image') }
  finally { bitmap?.close() }
}
export function boxPercent(box: [number, number, number, number], width: number, height: number) {
  return { left: box[0] / width * 100, top: box[1] / height * 100, width: (box[2] - box[0]) / width * 100, height: (box[3] - box[1]) / height * 100 }
}
