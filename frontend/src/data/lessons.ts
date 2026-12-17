import type { Alphabet,Letter,LocalizedText,Review } from './educational'
import { approvedMedia,hasApprovedMedia,hasInstructionalContent } from './educational'
export interface LessonDefinition {
 id:string; slug:string; alphabetId:string; order:number; title:LocalizedText; description:LocalizedText;
 letterIds:string[]; objectives:LocalizedText[]; contentAvailability:'derived';
 requiredMedia:{letterId:string;kind:'image-or-video'|'video'}[];
 prerequisiteIds:string[]; practice:{mode:'experimental-arabic'}|null; futureQuizId:null; review:Review
}
export interface LessonAvailability {status:'written-preview'|'partial'|'reviewed';readyLetters:number;totalLetters:number;approvedRequirements:number;totalRequirements:number}
export interface Lesson extends Omit<LessonDefinition,'contentAvailability'> {contentAvailability:LessonAvailability}
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-z][a-z0-9._-]{0,99}$/.test(v)
const text=(v:unknown):v is LocalizedText=>object(v)&&['en','ar'].every(k=>typeof v[k]==='string'&&(v[k] as string).trim().length>0&&(v[k] as string).length<=2000)
export function lessonAvailability(definition:LessonDefinition,letters:Letter[]):LessonAvailability{
 let readyLetters=0,approvedRequirements=0
 for(const letterId of definition.letterIds){
  const l=letters.find(l=>l.id===letterId)!,required=definition.requiredMedia.find(r=>r.letterId===letterId)!
  const media=required.kind==='video'?!!l.signLanguageSystemId&&l.contentStatus.video==='approved'&&approvedMedia(l.video):hasApprovedMedia(l)
  const instruction=hasInstructionalContent(l)
  approvedRequirements+=Number(media)+Number(instruction)
  if(media&&instruction)readyLetters++
 }
 return {status:readyLetters===definition.letterIds.length?'reviewed':approvedRequirements?'partial':'written-preview',readyLetters,totalLetters:definition.letterIds.length,approvedRequirements,totalRequirements:definition.letterIds.length*2}
}
export function validateLessons(value:unknown,alphabets:Alphabet[],letters:Letter[]):Lesson[]{
 const fail=():never=>{throw new Error('Invalid lesson catalog')}
 if(!object(value)||value.schemaVersion!==1||!Array.isArray(value.lessons)||value.lessons.length!==14)return fail()
 const seen=new Set<string>(),assigned=new Set<string>(),routes=new Set<string>()
 for(const l of value.lessons){
  if(!object(l)||!id(l.id)||seen.has(l.id)||typeof l.slug!=='string'||!/^lesson-[1-9][0-9]*$/.test(l.slug)||!alphabets.some(a=>a.id===l.alphabetId)||!Number.isInteger(l.order)||Number(l.order)<1||!text(l.title)||!text(l.description)||!Array.isArray(l.objectives)||!l.objectives.length||!l.objectives.every(text)||l.contentAvailability!=='derived'||!Array.isArray(l.letterIds)||!l.letterIds.length||l.letterIds.length>28||!Array.isArray(l.requiredMedia)||!Array.isArray(l.prerequisiteIds)||!l.prerequisiteIds.every(id)||new Set(l.prerequisiteIds).size!==l.prerequisiteIds.length||l.futureQuizId!==null||!object(l.review)||!['missing','candidate','under-review','approved','rejected'].includes(String(l.review.status)))return fail()
  if(l.review.status==='approved'&&(typeof l.review.reviewer!=='string'||!l.review.reviewer.trim()||typeof l.review.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(l.review.date)||!Number.isFinite(Date.parse(l.review.date))))return fail()
  if(l.review.status!=='approved'&&((l.review.reviewer!==null&&typeof l.review.reviewer!=='string')||(l.review.date!==null&&typeof l.review.date!=='string')))return fail()
  if(l.practice!==null&&(!object(l.practice)||l.practice.mode!=='experimental-arabic'||l.alphabetId!=='alphabet.arabic'))return fail()
  const route=`${l.alphabetId}/${l.slug}`;if(routes.has(route))return fail();routes.add(route);seen.add(l.id)
  for(const letterId of l.letterIds){if(!id(letterId)||assigned.has(letterId)||!letters.some(x=>x.id===letterId&&x.alphabetId===l.alphabetId))return fail();assigned.add(letterId)}
  if(l.requiredMedia.length!==l.letterIds.length||new Set(l.requiredMedia.map(r=>object(r)?r.letterId:null)).size!==l.letterIds.length)return fail()
  for(const r of l.requiredMedia){if(!object(r)||!l.letterIds.includes(r.letterId)||!['image-or-video','video'].includes(String(r.kind)))return fail();if(letters.find(x=>x.id===r.letterId)?.movement==='motion'&&r.kind!=='video')return fail()}
 }
 const definitions=value.lessons as unknown as LessonDefinition[]
 for(const a of alphabets){const path=definitions.filter(l=>l.alphabetId===a.id).sort((a,b)=>a.order-b.order);if(path.length!==7||path.some((l,i)=>l.order!==i+1)||letters.some(l=>l.alphabetId===a.id&&!assigned.has(l.id)))return fail()}
 for(const l of definitions)for(const p of l.prerequisiteIds){const before=definitions.find(x=>x.id===p);if(!before||before.alphabetId!==l.alphabetId||before.order>=l.order)return fail()}
 return structuredClone(definitions.map(l=>({...l,contentAvailability:lessonAvailability(l,letters)})).sort((a,b)=>a.alphabetId.localeCompare(b.alphabetId)||a.order-b.order))
}
