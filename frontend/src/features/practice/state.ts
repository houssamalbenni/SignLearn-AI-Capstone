import type {CameraState} from '../camera/session'

export type RecognitionState='idle'|'requesting_permission'|'camera_ready'|'detecting'|'no_detection'|'low_confidence'|'ambiguous_detection'|'stabilizing'|'stable_prediction'|'paused'|'camera_error'|'backend_unavailable'|'session_finished'
/** Presentation projection only: CameraSession remains the single lifecycle/inference owner. */
export function recognitionState(view:CameraState|null,finished=false):RecognitionState {
 if(finished)return 'session_finished'
 if(!view)return 'idle'
 if(view.status==='starting')return 'requesting_permission'
 if(view.error&&(view.error.status>=500||['backend_unavailable','timeout','overloaded'].includes(view.error.code)||view.error.status===429))return 'backend_unavailable'
 if(view.status==='error')return 'camera_error'
 if(view.status==='stopped')return 'idle'
 if(view.status==='paused'||view.status==='hidden')return 'paused'
 if(view.reason==='no_detection')return 'no_detection'
 if(view.reason==='low')return 'low_confidence'
 if(view.reason==='ambiguous')return 'ambiguous_detection'
 if(view.reason==='stable'&&view.stable)return 'stable_prediction'
 if(view.reason==='confirming')return 'stabilizing'
 return view.metrics.inFlight?'detecting':'camera_ready'
}

/** A target/retry scope owns its observations. Old-scope callbacks cannot decorate a new target. */
export function scopedObservation(currentScope:string,observation:{scope:string;view:CameraState}|null){return observation?.scope===currentScope?observation.view:null}
