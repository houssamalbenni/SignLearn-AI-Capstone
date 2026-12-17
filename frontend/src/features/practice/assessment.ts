import type {Alphabet,Letter,LetterMapping,ModelClass,Review} from '../../data/educational'
import {approvedMedia,hasInstructionalContent} from '../../data/educational'
import type {ModelInfo,Prediction,Detection} from '../../types/api'
import type {RecognitionState} from './state'

export type AssessmentState='assessment_unavailable'|'assessment_pending'|'target_matched'|'target_not_matched'|'inconclusive'
export interface AssessmentEvidence {
 modelId:string;checkpointVersion:string;letterId:string;signLanguageSystemId:string;
 conventionReview:Review;policyReview:Review;evaluationReview:Review;
 policyVersion:string;policySource:string;evaluationSource:string;independentEvaluation:boolean;
 taxonomy:ModelClass[];minConfidence:number;minObservations:number;maxAgeMs:number;
 rejectionValidated:boolean;motionValidated:boolean
}
export interface AssessmentContext {alphabet:Alphabet;target:Letter;model:ModelInfo|null;mapping:LetterMapping|null;evidence:AssessmentEvidence|null}
/** Deliberately closed in production. No UI preference, env flag or client request enables grading. */
export const productionAssessmentEnabled=false
const reviewed=(r:Review)=>r.status==='approved'&&!!r.reviewer?.trim()&&!!r.date&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&Number.isFinite(Date.parse(r.date))
export function assessmentEligibility(c:AssessmentContext,enabled=productionAssessmentEnabled):string[] {
 const reasons:string[]=[],{alphabet:a,target:t,model:m,mapping:p,evidence:e}=c
 if(!enabled)reasons.push('production_disabled')
 if(!m?.enabled||!m.ready||!m.educationalReady||!m.capabilities.educationalGrading||!m.languages.includes(a.language))reasons.push('model_unverified')
 if(!p||p.status!=='verified'||!p.recognitionAvailable||p.letterId!==t.id||p.modelId!==m?.id||!p.classes.length||!p.evidenceSource?.trim()||!p.reviewer?.trim()||!p.reviewDate||!Number.isFinite(Date.parse(p.reviewDate)))reasons.push('mapping_unverified')
 if(a.systemStatus!=='confirmed'||!a.signLanguageSystemId||t.alphabetId!==a.id||t.signLanguageSystemId!==a.signLanguageSystemId||!e||e.signLanguageSystemId!==a.signLanguageSystemId||!reviewed(e.conventionReview))reasons.push('convention_unverified')
 const reference=t.movement==='motion'?t.contentStatus.video==='approved'&&approvedMedia(t.video):t.contentStatus.image==='approved'&&approvedMedia(t.image)||t.contentStatus.video==='approved'&&approvedMedia(t.video)
 if(!reference||!hasInstructionalContent(t)||!reviewed(t.review))reasons.push('reference_unapproved')
 if(!e||e.modelId!==m?.id||e.checkpointVersion!==m?.modelVersion||e.letterId!==t.id||!e.policyVersion.trim()||!e.policySource.trim()||!e.evaluationSource.trim()||!e.independentEvaluation||!e.rejectionValidated||!reviewed(e.policyReview)||!reviewed(e.evaluationReview)||!Number.isFinite(e.minConfidence)||e.minConfidence<0||e.minConfidence>1||!Number.isInteger(e.minObservations)||e.minObservations<2||!Number.isFinite(e.maxAgeMs)||e.maxAgeMs<=0||e.taxonomy.length!==m?.classCount||new Set(e.taxonomy.map(x=>x.classId)).size!==e.taxonomy.length||e.taxonomy.some((x,i)=>x.classId!==i||!x.className.trim())||!p?.classes.every(x=>e.taxonomy.some(y=>y.classId===x.classId&&y.className===x.className)))reasons.push('evaluation_unverified')
 if(t.movement!=='static'&&(!e?.motionValidated||!m?.capabilities.motion))reasons.push('motion_unverified')
 return reasons
}
export interface AssessmentObservation {state:RecognitionState;raw:Prediction|null;stable:Detection|null;matchingObservations:number;ageMs:number}
/** Testable future policy; callers must supply reviewed checkpoint-bound evidence, never target-filter raw output. */
export function evaluateAssessment(c:AssessmentContext,o:AssessmentObservation,enabled=productionAssessmentEnabled):AssessmentState {
 if(assessmentEligibility(c,enabled).length)return 'assessment_unavailable'
 if(['idle','requesting_permission','camera_ready','detecting','stabilizing'].includes(o.state))return 'assessment_pending'
 if(o.state!=='stable_prediction'||!o.raw||!o.stable||o.raw.detectionStatus!=='detected'||o.raw.detections.length!==1||o.raw.modelId!==c.model!.id||o.raw.modelVersion!==c.model!.modelVersion||!Number.isFinite(o.ageMs)||o.ageMs<0||o.ageMs>c.evidence!.maxAgeMs||o.matchingObservations<c.evidence!.minObservations)return 'inconclusive'
 const d=o.raw.detections[0]!
 if(d.classId!==o.stable.classId||d.className!==o.stable.className||!Number.isFinite(d.confidence)||!Number.isFinite(o.stable.confidence)||Math.min(d.confidence,o.stable.confidence)<c.evidence!.minConfidence||!c.evidence!.taxonomy.some(x=>x.classId===d.classId&&x.className===d.className))return 'inconclusive'
 return c.mapping!.classes.some(x=>x.classId===d.classId&&x.className===d.className)?'target_matched':'target_not_matched'
}
