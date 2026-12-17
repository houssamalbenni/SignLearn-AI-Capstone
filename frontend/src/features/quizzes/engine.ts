import type {Letter,LocalizedText} from '../../data/educational'
import {approvedMedia,hasInstructionalContent} from '../../data/educational'
export const writtenTypes=['character-name','name-character','missing','matching','ordering','case'] as const
export type WrittenType=typeof writtenTypes[number]
export type QuizType=WrittenType|'mixed'
export interface QuizDefinition {id:string;alphabetId:string;lessonId:string|null;title:LocalizedText;letterIds:string[];types:QuizType[];version:1}
export interface QuizConfig {quizId:string;type:QuizType;count:number|'all';mode:'practice'|'test';seed:number;optionCount:number}
interface BaseQuestion {id:string;letterIds:string[]}
export type Question=(BaseQuestion&{kind:'character-name'|'name-character'|'case'|'missing';targetId:string;optionIds:string[];sequenceIds:string[]})|(BaseQuestion&{kind:'matching';leftIds:string[];rightIds:string[]})|(BaseQuestion&{kind:'ordering';shuffledIds:string[];orderedIds:string[]})
export type Answer={kind:'choice';id:string}|{kind:'matching';pairs:Record<string,string>}|{kind:'ordering';ids:string[]}
export type Outcome='correct'|'incorrect'|'unanswered'
export interface QuestionResult {questionId:string;outcome:Outcome;answer:Answer|null;letterIds:string[]}
export interface WrittenQuizResult {version:1;attemptId:string;quizId:string;scope:'written-alphabet';config:QuizConfig;startedAt:number;submittedAt:number;durationMs:number;total:number;correct:number;incorrect:number;unanswered:number;percentage:number;questions:QuestionResult[];perLetter:Record<string,{correct:number;incorrect:number;unanswered:number}>}
export function seededRandom(seed:number){let value=seed>>>0;return()=>{value+=0x6D2B79F5;let x=value;x=Math.imul(x^x>>>15,x|1);x^=x+Math.imul(x^x>>>7,x|61);return ((x^x>>>14)>>>0)/4294967296}}
export function shuffled<T>(values:readonly T[],random:()=>number){const a=[...values];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j]!,a[i]!]}return a}
export const normalizeChoice=(value:string)=>[...value.normalize('NFKC')].filter(char=>char!=='\u0640'&&!(char>='\u064b'&&char<='\u065f')&&char!=='\u0670').join('').trim().toLocaleLowerCase('en')
/** English names stay in English: Arabic transliterations for B/P are identical in the source catalog. */
export function quizName(letter:Letter,locale:'ar'|'en'){return letter.name[letter.alphabetId==='alphabet.english'?'en':locale]}
function uniqueChoices(letters:Letter[],type:WrittenType){return ['en','ar'].every(locale=>new Set(letters.map(l=>normalizeChoice(type==='character-name'||type==='matching'?quizName(l,locale as 'en'|'ar'):type==='case'?l.lowercase??'':l.character))).size===letters.length)}
export function compatibleTypes(letters:Letter[]):QuizType[]{if(letters.length<2)return [];return [...writtenTypes.filter(type=>(type!=='case'||letters.every(l=>l.alphabetId==='alphabet.english'&&!!l.lowercase))&&uniqueChoices(letters,type)),'mixed']}
export function questionPool(letters:Letter[],type:WrittenType,random:()=>number,optionCount=4):Question[]{
 if(!compatibleTypes(letters).includes(type))return []
 const sorted=[...letters].sort((a,b)=>a.order-b.order),ids=sorted.map(l=>l.id),size=Math.min(4,ids.length)
 if(type==='matching'||type==='ordering'){
  return ids.slice(0,ids.length-size+1).map((_,i)=>{const window=ids.slice(i,i+size),order=shuffled(window,random);if(order.every((id,n)=>id===window[n]))order.push(order.shift()!)
   const id=`q.v1.${type}.${window.join('+')}`
   return type==='matching'?{id,kind:type,letterIds:window,leftIds:shuffled(window,random),rightIds:order}:{id,kind:type,letterIds:window,orderedIds:window,shuffledIds:order}
  })
 }
 return sorted.map((target,index)=>{
  const options=[target.id,...shuffled(ids.filter(id=>id!==target.id),random).slice(0,Math.max(1,Math.min(optionCount,ids.length))-1)]
  const start=Math.max(0,Math.min(index-1,ids.length-Math.min(3,ids.length))),sequence=type==='missing'?ids.slice(start,start+Math.min(3,ids.length)):[]
  return {id:`q.v1.${type}.${target.id}`,kind:type,targetId:target.id,letterIds:type==='missing'?sequence:[target.id],optionIds:shuffled(options,random),sequenceIds:sequence}
 })
}
export function generateQuestions(letters:Letter[],config:QuizConfig):Question[]{
 if(!Number.isInteger(config.seed)||!Number.isInteger(config.optionCount)||config.optionCount<2||config.optionCount>6||!['practice','test'].includes(config.mode)||config.count!=='all'&&(!Number.isInteger(config.count)||config.count<=0))throw new Error('Invalid quiz configuration')
 if(!compatibleTypes(letters).includes(config.type))return []
 const random=seededRandom(config.seed),types=config.type==='mixed'?writtenTypes.filter(type=>compatibleTypes(letters).includes(type)):[config.type]
 const pools=types.map(type=>shuffled(questionPool(letters,type,random,config.optionCount),random)),questions:Question[]=[]
 // Round-robin shuffled type order balances a mixed prefix without repeating a question identity.
 const order=shuffled(pools.map((_,i)=>i),random)
 while(pools.some(p=>p.length))for(const index of order){const next=pools[index]!.shift();if(next)questions.push(next)}
 return config.count==='all'?questions:questions.slice(0,Math.min(config.count,questions.length))
}
export function correctAnswer(q:Question):Answer {
 if(q.kind==='matching')return {kind:'matching',pairs:Object.fromEntries(q.leftIds.map(id=>[id,id]))}
 if(q.kind==='ordering')return {kind:'ordering',ids:[...q.orderedIds]}
 return {kind:'choice',id:q.targetId}
}
export function validAnswer(q:Question,a:Answer):boolean {
 if(q.kind==='matching')return a.kind==='matching'&&Object.keys(a.pairs).every(id=>q.leftIds.includes(id))&&Object.values(a.pairs).every(id=>q.rightIds.includes(id))&&new Set(Object.values(a.pairs)).size===Object.values(a.pairs).length
 if(q.kind==='ordering')return a.kind==='ordering'&&a.ids.length<=q.orderedIds.length&&new Set(a.ids).size===a.ids.length&&a.ids.every(id=>q.orderedIds.includes(id))
 return a.kind==='choice'&&q.optionIds.includes(a.id)
}
export function completeAnswer(q:Question,a:Answer|null|undefined){return !!a&&validAnswer(q,a)&&(q.kind==='matching'?a.kind==='matching'&&Object.keys(a.pairs).length===q.leftIds.length:q.kind==='ordering'?a.kind==='ordering'&&a.ids.length===q.orderedIds.length:true)}
export function outcome(q:Question,a:Answer|null|undefined):Outcome {
 if(!completeAnswer(q,a))return 'unanswered'
 const correct=correctAnswer(q)
 if(correct.kind==='choice'&&a!.kind==='choice')return correct.id===a!.id?'correct':'incorrect'
 if(correct.kind==='matching'&&a!.kind==='matching')return Object.entries(correct.pairs).every(([id,value])=>a!.kind==='matching'&&a!.pairs[id]===value)?'correct':'incorrect'
 return correct.kind==='ordering'&&a!.kind==='ordering'&&correct.ids.every((id,i)=>a!.kind==='ordering'&&a!.ids[i]===id)?'correct':'incorrect'
}
export function scoreQuestions(questions:Question[],answers:Record<string,Answer>,meta:{attemptId:string;config:QuizConfig;startedAt:number;submittedAt:number}):WrittenQuizResult {
 const results=questions.map(q=>({questionId:q.id,outcome:outcome(q,answers[q.id]),answer:answers[q.id]?structuredClone(answers[q.id]!):null,letterIds:[...q.letterIds]})),perLetter:WrittenQuizResult['perLetter']={}
 for(const [index,r] of results.entries()){
  const q=questions[index]!;const ids='targetId' in q?[q.targetId]:[] // Full-question pair/order scoring cannot attribute individual mastery.
  for(const id of ids){perLetter[id]??={correct:0,incorrect:0,unanswered:0};perLetter[id]![r.outcome]++}
 }
 const correct=results.filter(r=>r.outcome==='correct').length
 return {version:1,attemptId:meta.attemptId,quizId:meta.config.quizId,scope:'written-alphabet',config:structuredClone(meta.config),startedAt:meta.startedAt,submittedAt:meta.submittedAt,durationMs:Math.max(0,meta.submittedAt-meta.startedAt),total:questions.length,correct,incorrect:results.filter(r=>r.outcome==='incorrect').length,unanswered:results.filter(r=>r.outcome==='unanswered').length,percentage:questions.length?Math.round(correct/questions.length*100):0,questions:results,perLetter}
}
export type FutureQuizType='sign-image-letter'|'letter-sign-image'|'video-letter'|'sign-matching'|'webcam'
export type FutureQuestion=(BaseQuestion&{kind:'sign-image-letter'|'letter-sign-image'|'sign-matching';reviewedAssetIds:string[];contentVersion:string})|(BaseQuestion&{kind:'video-letter';reviewedVideoId:string;contentVersion:string})|(BaseQuestion&{kind:'webcam';modelId:string;checkpointVersion:string;mappingVersion:string;assessmentPolicyVersion:string})
export type ExtensibleQuestion=Question|FutureQuestion
/** No future renderer is enabled. Readiness can be inspected with isolated approval fixtures. */
export function futureContentReady(type:FutureQuizType,letters:Letter[],verifiedAi=false){
 if(!letters.length)return false
 if(type==='webcam')return verifiedAi&&false // production assessment remains closed
 return letters.every(l=>!!l.signLanguageSystemId&&hasInstructionalContent(l)&&(type==='video-letter'?l.contentStatus.video==='approved'&&approvedMedia(l.video):l.movement==='static'&&l.contentStatus.image==='approved'&&approvedMedia(l.image)))
}
