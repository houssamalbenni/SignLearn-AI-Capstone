import {describe,it,expect} from 'vitest'
import fixtures from '../hand-geometry/__tests__/synthetic-geometry.json'
import {experimentalFeedback} from './feedback'
import {compareTemplate,correctionTips} from '../hand-geometry/templates'
import type {HandGeometry,GeometryState} from '../hand-geometry/geometry'
import type {CameraState} from '../camera/session'
const target='letter.english.c',at=10000
const reference=(letter='letter.english.c')=>structuredClone(fixtures.find(r=>r.letterId===letter)!.geometry) as HandGeometry
const geometry=(hand=reference()):GeometryState=>({status:'ready',at,hands:[hand],latencyMs:12})
function prediction(name='C',confidence=.96):CameraState{const classId='ABCDEFGHIKLMNOPQRSTUVWXY'.indexOf(name),d={classId,className:name,confidence,boundingBox:[10,10,290,290] as [number,number,number,number]};return {status:'active',active:true,raw:{modelId:'english-asl-yolov8n',modelVersion:'unit-test-only',detections:[d],detectionStatus:'detected',image:{width:300,height:300},requestId:'mocked-unit',timingMs:{decode:1,inference:20,total:22}},stable:d,reason:'stable',matchingObservations:8,samples:[{at,modelMs:20,requestMs:30,endToEndMs:32}]} as CameraState}
const decision=(h=geometry(),v=prediction())=>experimentalFeedback(target,v,h,at)
function alter(hand:HandGeometry,finger:'index'|'middle'|'ring'|'pinky',extension:number,angle:number){const n=['thumb','index','middle','ring','pinky'].indexOf(finger);hand.extension[finger]=extension;hand.angles[finger]=[angle,angle,angle];hand.features[n*3]=extension;hand.features[n*3+1]=angle/180;hand.features[n*3+2]=angle/180;return hand}
describe('MOCKED YOLO + SYNTHETIC aggregate-template geometry: conservative feedback',()=>{
 it('correct target reference can produce experimental TRUE',()=>{expect(decision().state).toBe('true')})
 it('different valid letter produces FALSE',()=>{expect(decision(geometry(reference('letter.english.f')),prediction('F')).state).toBe('false')})
 it('insufficient finger extension cannot become TRUE',()=>{const h=alter(reference(),'index',.2,55);expect(decision(geometry(h)).state).not.toBe('true')})
 it('incorrect thumb position is measured and rejected',()=>{const h=reference();h.distances['thumb-index']!+=1;h.features[15]!+=1;const d=decision(geometry(h));expect(d.state).toBe('false');expect(d.differences.some(x=>x.kind==='thumb-position')).toBe(true)})
 it('partially formed gesture cannot become TRUE',()=>{const h=alter(alter(reference(),'index',.3,60),'middle',.3,60);expect(decision(geometry(h)).state).not.toBe('true')})
 it('random geometry cannot become TRUE',()=>{const h=reference();for(const f of ['index','middle','ring','pinky'] as const)alter(h,f,.1,25);expect(decision(geometry(h)).state).not.toBe('true')})
 it('closed fist incompatible with target cannot become TRUE',()=>{const h=reference();for(const f of ['index','middle','ring','pinky'] as const)alter(h,f,.2,60);expect(decision(geometry(h)).state).toBe('false')})
 it('no hand overrides even confident target recognition',()=>{expect(decision({...geometry(),hands:[]}).state).toBe('retry')})
 it('multiple hands are ambiguous',()=>{expect(decision({...geometry(),hands:[reference(),reference()]}).state).toBe('retry')})
 it('low confidence is TRY AGAIN, never incorrect',()=>{expect(decision(geometry(),prediction('C',.5)).state).toBe('retry')})
 it('unstable prediction is TRY AGAIN',()=>{expect(decision(geometry(),{...prediction(),stable:null,matchingObservations:2}).state).toBe('retry')})
 it('high confidence WRONG recognition of target with incompatible real reference geometry cannot be TRUE',()=>{expect(decision(geometry(reference('letter.english.f')),prediction('C',.999)).state).not.toBe('true')})
 it('stale landmarks and YOLO observations expire',()=>{expect(experimentalFeedback(target,prediction(),geometry(),at+701).state).toBe('retry');expect(decision(geometry(),{...prediction(),samples:[{at:at-2000,modelMs:20,requestMs:30,endToEndMs:40}]}).state).toBe('retry')})
 it('unreliable hand geometry is not accepted',()=>{expect(decision(geometry({...reference(),reliable:false})).state).toBe('retry')})
 it('unsupported targets show only basic model agreement',()=>{const f=experimentalFeedback('letter.english.o',prediction('O'),geometry(),at);expect(f.state).toBe('retry');expect(f.basicAgreement).toBe(true)})
 it('wrong taxonomy ID/name combinations fail closed',()=>{const v=prediction();v.raw!.detections[0]!.classId=23;expect(decision(geometry(),v).state).toBe('retry')})
 it('orientation mismatch cannot be TRUE',()=>{const h=reference();h.orientation.roll+=Math.PI;expect(compareTemplate(target,h).strongMismatch).toBe(true);expect(decision(geometry(h)).state).toBe('false')})
})
describe('deterministic bilingual measured corrections',()=>{
 it('only emits corrections for supplied measurements',()=>{expect(correctionTips([],'en')).toEqual([]);expect(correctionTips([{kind:'extend',finger:'index',measured:.2,reference:.9}],'en')).toEqual(['Straighten your index finger.']);expect(correctionTips([{kind:'spacing',measured:1,reference:.2}],'ar')[0]).toContain('قرّب')})
})
it('rejects a high-confidence detection that does not spatially overlap the hand',()=>{const v=prediction();v.raw!.detections[0]!.boundingBox=[0,0,5,5];expect(decision(geometry(),v).reason).toBe('hand-box-mismatch')})
