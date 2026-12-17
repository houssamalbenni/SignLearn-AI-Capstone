import type {CameraState} from '../camera/session'
import type {GeometryState} from '../hand-geometry/geometry'
import {compareTemplate} from '../hand-geometry/templates'
import type {Difference} from '../hand-geometry/templates'
import {arabicClass,targetClass} from '../recognition/arabicMapping'
export interface Feedback{state:'true'|'false'|'retry';reason:string;basicAgreement:boolean;differences:Difference[];referenceCount:number}
export function experimentalFeedback(targetId:string,view:CameraState|null,geometry:GeometryState,now:number):Feedback{
 const answer=(state:Feedback['state'],reason:string,basicAgreement=false,differences:Difference[]=[],referenceCount=0):Feedback=>({state,reason,basicAgreement,differences,referenceCount})
 if(!view||view.status!=='active'||view.error)return answer('retry','camera')
 if(geometry.status!=='ready'||now-geometry.at>700||now<geometry.at)return answer('retry','geometry-unavailable')
 if(!geometry.hands.length)return answer('retry','no-hand')
 if(geometry.hands.length!==1)return answer('retry','multiple-hands')
 const hand=geometry.hands[0]!;if(!hand.reliable)return answer('retry','unclear-hand')
 const raw=view.raw,d=raw?.detections.length===1?raw.detections[0]:null,last=view.samples.at(-1)
 if(!raw||!d)return answer('retry','no-single-detection')
 if(!last||now-last.at>1200||Math.abs(last.at-geometry.at)>900)return answer('retry','stale')
 if(!view.stable||view.reason!=='stable'||(view.matchingObservations??0)<8||view.stable.classId!==d.classId||view.stable.className!==d.className)return answer('retry','unstable')
 if(!Number.isFinite(d.confidence)||Math.min(d.confidence,view.stable.confidence)<.7)return answer('retry','low-confidence')
 const xs=hand.points.map(p=>p.x),ys=hand.points.map(p=>p.y),a=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],b=[d.boundingBox[0]/raw.image.width,d.boundingBox[1]/raw.image.height,d.boundingBox[2]/raw.image.width,d.boundingBox[3]/raw.image.height]
 const intersection=Math.max(0,Math.min(a[2]!,b[2]!)-Math.max(a[0]!,b[0]!))*Math.max(0,Math.min(a[3]!,b[3]!)-Math.max(a[1]!,b[1]!)),union=(a[2]!-a[0]!)*(a[3]!-a[1]!)+(b[2]!-b[0]!)*(b[3]!-b[1]!)-intersection
 if(!Number.isFinite(union)||union<=0||intersection/union<.15)return answer('retry','hand-box-mismatch')
 let detectedId:string|null
 if(targetId.startsWith('letter.arabic.')){const target=targetClass(raw.modelId,targetId),observed=arabicClass(raw.modelId,d.classId,d.className);if(!target||!observed?.supported)return answer('retry','mapping');detectedId=observed.educationalLetterId}
 else {const letters='ABCDEFGHIKLMNOPQRSTUVWXY';if(raw.modelId!=='english-asl-yolov8n'||d.className.length!==1||letters.indexOf(d.className)!==d.classId||!letters.includes(targetId.split('.').at(-1)!.toUpperCase()))return answer('retry','mapping');detectedId='letter.english.'+d.className.toLowerCase()}
 if(detectedId!==targetId){const comparison=compareTemplate(targetId,hand);return answer('false','different-letter',false,comparison.available?comparison.differences:[],comparison.referenceCount)}
 const comparison=compareTemplate(targetId,hand)
 if(!comparison.available)return answer('retry','reference-unavailable',true,[],comparison.referenceCount)
 if(comparison.compatible)return answer('true','geometry-match',true,[],comparison.referenceCount)
 if(comparison.strongMismatch)return answer('false','geometry-mismatch',true,comparison.differences,comparison.referenceCount)
 return answer('retry','uncertain-geometry',true,comparison.differences,comparison.referenceCount)
}
