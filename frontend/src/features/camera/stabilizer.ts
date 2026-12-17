import type { Detection, Prediction } from '../../types/api'
export type StabilityReason = 'waiting' | 'confirming' | 'stable' | 'low' | 'ambiguous' | 'no_detection' | 'expired'
export function intersectionOverUnion(a: number[], b: number[]) {
  const area = (x: number[]) => Math.max(0,x[2]!-x[0]!) * Math.max(0,x[3]!-x[1]!)
  const shared = Math.max(0,Math.min(a[2]!,b[2]!)-Math.max(a[0]!,b[0]!)) * Math.max(0,Math.min(a[3]!,b[3]!)-Math.max(a[1]!,b[1]!))
  return shared / Math.max(1e-9,area(a)+area(b)-shared)
}
export class Stabilizer {
  private previous: Detection | null = null
  private count = 0
  private lastAt = -Infinity
  stable: Detection | null = null
  reason: StabilityReason = 'waiting'
  constructor(privateConfig: { minConfidence: number; holdFrames: number; expiryMs: number; minIou: number }) { this.config = privateConfig }
  get matchingObservations(){return Math.min(this.count,this.config.holdFrames)}
  readonly config: { minConfidence: number; holdFrames: number; expiryMs: number; minIou: number }
  reset(reason: StabilityReason = 'waiting') { this.previous=null; this.count=0; this.lastAt=-Infinity; this.stable=null; this.reason=reason }
  update(result: Prediction, at: number) {
    if(at-this.lastAt >= this.config.expiryMs) this.reset('expired')
    if(result.detections.length !== 1) { this.reset(result.detections.length ? 'ambiguous' : 'no_detection'); return }
    const detection=result.detections[0]!
    if(detection.confidence < this.config.minConfidence) { this.reset('low'); return }
    const same = this.previous?.classId===detection.classId && intersectionOverUnion(this.previous.boundingBox,detection.boundingBox)>=this.config.minIou
    this.count = same ? this.count+1 : 1
    this.previous=detection; this.lastAt=at
    this.stable = this.count>=this.config.holdFrames ? detection : null
    this.reason=this.stable ? 'stable' : 'confirming'
  }
  expire(at: number) { if(this.previous && at-this.lastAt>=this.config.expiryMs) this.reset('expired') }
}
