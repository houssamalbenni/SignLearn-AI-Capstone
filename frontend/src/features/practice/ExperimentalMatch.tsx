import type {CameraState} from '../camera/session'
export function demoComparison(view:CameraState|null,expected:string|null){
 const raw=view?.raw,one=raw?.detections.length===1?raw.detections[0]:null
 if(!expected||view?.status!=='active'||view.error||!one||!view.stable||one.classId!==view.stable.classId||one.confidence<.4)return {state:'retry' as const,predicted:one?.className??null,confidence:one?.confidence??null}
 return {state:one.className===expected?'true' as const:'false' as const,predicted:one.className,confidence:one.confidence}
}
export function ExperimentalMatch({view,expected}:{view:CameraState|null;expected:string|null}){
 const result=demoComparison(view,expected)
 const label=(value:string|null)=>value?({aleff:'Alif (aleff)',bb:'Baa (bb)',ain:'Ayn (ain)'} as Record<string,string>)[value]??value:'No detection'
 return <div className={`demo-match demo-${result.state}`} role="status" data-testid="demo-match" data-result={result.state}>
  <div className="demo-comparison"><span>EXPECTED <strong>{expected?label(expected):'Unavailable'}</strong></span><span>PREDICTED <strong>{label(result.predicted)}</strong></span><span>CONFIDENCE <strong>{result.confidence===null?'—':(result.confidence*100).toFixed(1)+'%'}</strong></span></div>
  <h2>{result.state==='true'?'TRUE — Correct Match':result.state==='false'?'FALSE — Incorrect Match':'TRY AGAIN'}</h2>
  <p>Experimental label comparison · Not proficiency grading</p>
 </div>
}
