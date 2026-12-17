import templates from './templates.json'
import type {Finger,HandGeometry} from './geometry'
import {fingers} from './geometry'
export type Difference={kind:'extend'|'bend';finger:Finger;measured:number;reference:number}|{kind:'thumb-position'|'spacing'|'orientation';measured:number;reference:number}
export interface TemplateComparison{available:boolean;compatible:boolean;strongMismatch:boolean;distance:number|null;differences:Difference[];referenceCount:number;reason:string}
export function compareTemplate(letterId:string,hand:HandGeometry):TemplateComparison{
 const template=templates.templates.find(t=>t.letterId===letterId&&t.handedness===hand.handedness)
 const none={available:false,compatible:false,strongMismatch:false,distance:null,differences:[],referenceCount:template?.referenceCount??0,reason:'No supported calibrated handshape reference for this target/hand.'}
 if(!template||template.referenceCount<3)return none
 if(!hand.reliable||hand.features.length!==template.features.length||!hand.features.every(Number.isFinite))return {...none,reason:'Unreliable hand geometry.'}
 const empirical=template as typeof template & {featureMin?:number[];featureMax?:number[];nearestOtherTrainingDistance?:number}
 const low=(i:number,fallback:number)=>empirical.featureMin?.[i]??fallback,high=(i:number,fallback:number)=>empirical.featureMax?.[i]??fallback
 const distance=Math.sqrt(hand.features.reduce((n,x,i)=>n+(x-template.features[i]!)**2,0)/hand.features.length),differences:Difference[]=[]
 fingers.forEach((finger,i)=>{const measured=hand.extension[finger],reference=template.features[i*3]!;if(measured<low(i*3,reference-.12)&&hand.angles[finger][1]!/180<low(i*3+1,template.features[i*3+1]!-.08))differences.push({kind:'extend',finger,measured,reference});else if(measured>high(i*3,reference+.12)&&hand.angles[finger][1]!/180>high(i*3+1,template.features[i*3+1]!+.08))differences.push({kind:'bend',finger,measured,reference})})
 const thumb=hand.distances['thumb-index']!,thumbRef=template.features[15]!
 if(thumb<low(15,thumbRef-.24)||thumb>high(15,thumbRef+.24))differences.push({kind:'thumb-position',measured:thumb,reference:thumbRef})
 const spacing=hand.distances['index-middle']!,spacingRef=template.features[19]!
 if(spacing>high(19,spacingRef+.3))differences.push({kind:'spacing',measured:spacing,reference:spacingRef})
 const rollDelta=Math.abs(Math.atan2(Math.sin(hand.orientation.roll-template.roll),Math.cos(hand.orientation.roll-template.roll)))
 if(rollDelta>template.rollTolerance)differences.push({kind:'orientation',measured:hand.orientation.roll,reference:template.roll})
 // Empirical templates use the observed aggregate envelope. Small single-feature variation
 // inside that measured envelope is not evidence for a correction.
 if(empirical.featureMin&&distance<=template.radius&&rollDelta<=template.rollTolerance)differences.length=0
 const compatible=distance<=template.radius&&!differences.length
 const strongMismatch=empirical.featureMin?distance>=(empirical.nearestOtherTrainingDistance??Infinity)&&differences.length>0:distance>template.radius*1.8&&differences.length>=1||rollDelta>template.rollTolerance*1.5
 return {available:true,compatible,strongMismatch,distance,differences,referenceCount:template.referenceCount,reason:compatible?'Measured handshape agrees with development references.':'Measured handshape differs from development references.'}
}
const fingerNames={en:{thumb:'thumb',index:'index finger',middle:'middle finger',ring:'ring finger',pinky:'little finger'},ar:{thumb:'إبهامك',index:'سبّابتك',middle:'إصبعك الوسطى',ring:'إصبعك البنصر',pinky:'إصبعك الخنصر'}}
export function correctionTips(differences:Difference[],language:'ar'|'en'):string[]{return differences.slice(0,2).map(d=>{
 if(d.kind==='extend')return language==='ar'?`حاول مدّ ${fingerNames.ar[d.finger]} أكثر.`:`Straighten your ${fingerNames.en[d.finger]}.`
 if(d.kind==='bend')return language==='ar'?`حاول ثني ${fingerNames.ar[d.finger]} أكثر.`:`Bend your ${fingerNames.en[d.finger]} a little more.`
 if(d.kind==='thumb-position')return language==='ar'?'عدّل موضع إبهامك مقارنةً بالمرجع.':'Adjust your thumb position to match the reference.'
 if(d.kind==='spacing')return language==='ar'?'قرّب أصابعك من بعضها.':'Bring your fingers closer together.'
 return language==='ar'?'عدّل دوران يدك ليتوافق مع المرجع.':'Rotate your hand to match the reference.'
})}
