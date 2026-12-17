import {expect,it} from 'vitest'
import {recognitionState,scopedObservation} from '../features/practice/state'
import {assessmentEligibility,evaluateAssessment,productionAssessmentEnabled} from '../features/practice/assessment'
import type {AssessmentContext,AssessmentEvidence,AssessmentObservation} from '../features/practice/assessment'
import type {CameraState} from '../features/camera/session'
import {bundledEducation} from '../data/educationalCatalog'
import {validateEducation} from '../data/educational'
import {ApiError} from '../services/client'
const camera=(patch:Partial<CameraState>={}):CameraState=>({status:'active',active:true,mirror:true,devices:[],selected:'',width:640,height:480,raw:null,stable:null,reason:'waiting',error:null,metrics:{captured:0,succeeded:0,failed:0,overload:0,cancelled:0,skipped:0,previewFrames:0,elapsedMs:0,previewFps:0,inferenceFps:0,requestMs:0,endToEndMs:0,modelMs:0,inFlight:false,inputWidth:0,inputHeight:0},samples:[],...patch})
const detection={classId:0,className:'TEST_A',confidence:.9,boundingBox:[0,0,30,30] as [number,number,number,number]}
it.each([
 ['idle',{status:'stopped'}],['requesting_permission',{status:'starting'}],['camera_ready',{}],['detecting',{metrics:{...camera().metrics,inFlight:true}}],['no_detection',{reason:'no_detection'}],['low_confidence',{reason:'low'}],['ambiguous_detection',{reason:'ambiguous'}],['stabilizing',{reason:'confirming',matchingObservations:5}],['stable_prediction',{reason:'stable',stable:detection}],['paused',{status:'paused'}],['paused',{status:'hidden'}],['camera_error',{status:'error'}],['backend_unavailable',{error:new ApiError('backend_unavailable',503)}],['backend_unavailable',{error:new ApiError('overloaded',429)}],['camera_ready',{reason:'expired'}],
] as const)('projects camera state %s without target-based filtering',(expected,patch)=>expect(recognitionState(camera(patch))).toBe(expected))
it('prioritizes explicit finished state and discards observations from another target or retry generation',()=>{
 const view=camera({stable:detection,reason:'stable'});expect(recognitionState(view,true)).toBe('session_finished');expect(recognitionState(null)).toBe('idle')
 expect(scopedObservation('b:1',{scope:'a:1',view})).toBeNull();expect(scopedObservation('a:2',{scope:'a:1',view})).toBeNull();expect(scopedObservation('a:1',{scope:'a:1',view})).toBe(view)
})
const review={status:'approved' as const,reviewer:'ISOLATED TEST FIXTURE ONLY',date:'2026-12-15'}
function fixture():AssessmentContext {
 const catalog=validateEducation(bundledEducation),target=catalog.letters[0]!,alphabet=catalog.alphabets[0]!
 target.movement='static';target.review={...review};target.contentStatus.image='approved';target.contentStatus.instructions='approved'
 target.image={src:'/assets/educational/arabic/images/test.png',alt:{en:'TEST',ar:'TEST'},sourceUrl:'https://example.org/test',attribution:{en:'TEST',ar:'TEST'},licenseStatus:'public-domain',review:{...review},transcript:null}
 target.instructions={handPosition:null,fingerPosition:null,thumbPosition:null,palmOrientation:null,movement:null,steps:[{en:'TEST ONLY',ar:'TEST ONLY'}],tips:[]}
 const taxonomy=[{classId:0,className:'TEST_A'},{classId:1,className:'TEST_B'}]
 const evidence:AssessmentEvidence={modelId:'test-model',checkpointVersion:'test-checkpoint',letterId:target.id,signLanguageSystemId:alphabet.signLanguageSystemId!,conventionReview:{...review},policyReview:{...review},evaluationReview:{...review},policyVersion:'TEST_POLICY',policySource:'TEST ONLY',evaluationSource:'TEST ONLY',independentEvaluation:true,taxonomy,minConfidence:.8,minObservations:8,maxAgeMs:500,rejectionValidated:true,motionValidated:false}
 return {alphabet,target,model:{id:'test-model',enabled:true,modelVersion:'test-checkpoint',adapter:'test-only',languages:['ar'],inputModality:'image',classCount:2,ready:true,educationalReady:true,unavailableReason:null,capabilities:{rawDetection:true,handPresence:false,educationalGrading:true,motion:false}},mapping:{letterId:target.id,modelId:'test-model',classes:[taxonomy[0]!],status:'verified',recognitionAvailable:true,evidenceSource:'TEST ONLY',reviewer:'TEST ONLY',reviewDate:'2026-12-15'},evidence}
}
const observation=():AssessmentObservation=>({state:'stable_prediction',raw:{requestId:'test',detectionStatus:'detected',modelId:'test-model',modelVersion:'test-checkpoint',language:'ar',image:{width:640,height:480},detections:[{...detection}],timingMs:{decode:0,inference:0,total:0}},stable:{...detection},matchingObservations:8,ageMs:50})
it('keeps the production gate closed even with a fully reviewed isolated fixture',()=>{
 const c=fixture();expect(productionAssessmentEnabled).toBe(false);expect(assessmentEligibility(c)).toContain('production_disabled');expect(evaluateAssessment(c,observation())).toBe('assessment_unavailable');expect(assessmentEligibility(c,true)).toEqual([])
})
it.each(['mapping','checkpoint','model','convention','reference','instructions','rejection','evaluation','policy','confidence','age','count','taxonomy','motion','letter'] as const)('fails closed for missing or incompatible %s evidence',kind=>{
 const c=fixture()
 if(kind==='mapping')c.mapping!.status='proposed'
 if(kind==='checkpoint')c.evidence!.checkpointVersion='other'
 if(kind==='model')c.model!.enabled=false
 if(kind==='convention')c.evidence!.conventionReview.status='candidate'
 if(kind==='reference')c.target.image!.review.status='candidate'
 if(kind==='instructions')c.target.contentStatus.instructions='missing'
 if(kind==='rejection')c.evidence!.rejectionValidated=false
 if(kind==='evaluation')c.evidence!.independentEvaluation=false
 if(kind==='policy')c.evidence!.policySource=''
 if(kind==='confidence')c.evidence!.minConfidence=NaN
 if(kind==='age')c.evidence!.maxAgeMs=-1
 if(kind==='count')c.evidence!.minObservations=1
 if(kind==='taxonomy')c.evidence!.taxonomy=[{classId:0,className:'WRONG'},c.evidence!.taxonomy[1]!]
 if(kind==='motion')c.target.movement='motion'
 if(kind==='letter')c.evidence!.letterId='other'
 expect(assessmentEligibility(c,true).length).toBeGreaterThan(0);expect(evaluateAssessment(c,observation(),true)).toBe('assessment_unavailable')
})
it('evaluates matched and unmatched original classes only in isolated eligible fixtures',()=>{
 const c=fixture(),o=observation();expect(evaluateAssessment(c,o,true)).toBe('target_matched')
 o.raw!.detections[0]!.classId=1;o.raw!.detections[0]!.className='TEST_B';o.stable={...o.raw!.detections[0]!};expect(evaluateAssessment(c,o,true)).toBe('target_not_matched')
})
it.each(['empty','low','multiple','stale','wrong-version','wrong-model','unstable','nan','paused','error'] as const)('withholds judgment for %s observations even when evidence is eligible',kind=>{
 const c=fixture(),o=observation()
 if(kind==='empty'){o.raw!.detections=[];o.state='no_detection'}
 if(kind==='low')o.raw!.detections[0]!.confidence=.2
 if(kind==='multiple')o.raw!.detections.push({...detection})
 if(kind==='stale')o.ageMs=1000
 if(kind==='wrong-version')o.raw!.modelVersion='other'
 if(kind==='wrong-model')o.raw!.modelId='other'
 if(kind==='unstable')o.matchingObservations=3
 if(kind==='nan')o.ageMs=NaN
 if(kind==='paused')o.state='paused'
 if(kind==='error')o.state='backend_unavailable'
 expect(evaluateAssessment(c,o,true)).toBe('inconclusive')
})
it('keeps eligible in-progress observations pending',()=>expect(evaluateAssessment(fixture(),{...observation(),state:'stabilizing'},true)).toBe('assessment_pending'))
