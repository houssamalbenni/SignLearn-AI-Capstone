import {request} from '../../services/client'
import type {Difference} from '../hand-geometry/templates'
export interface CorrectionResult{tips:string[];source:'rule-based'|'local-llm';fallback_reason:string|null}
export async function measuredCorrections(targetId:string,language:'ar'|'en',differences:Difference[],signal:AbortSignal):Promise<CorrectionResult>{
 const value=await request<CorrectionResult>('/api/v1/corrections',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({target_id:targetId,language,differences:differences.slice(0,5).map(d=>({kind:d.kind,...('finger' in d?{finger:d.finger}:{}),measured:d.measured,reference:d.reference}))})},signal)
 if(!value||!['rule-based','local-llm'].includes(value.source)||!Array.isArray(value.tips)||value.tips.length>2||!value.tips.every(t=>typeof t==='string'&&t.length<=200))throw Error('Invalid correction response')
 return value
}
