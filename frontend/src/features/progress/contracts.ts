import type {Question} from '../quizzes/engine'
import type {QuizSession} from '../quizzes/session'
import {generateQuestions,scoreQuestions,validAnswer,completeAnswer} from '../quizzes/engine'
export interface GuestProfile {id:'guest';version:1;createdAt:string}
export interface Activity {id:string;version:1;alphabetId:string;letterId:string|null;lessonId:string|null;createdAt:string;updatedAt:string;localDate:string;timeZone:string;sourceSessionId:string;type:'explore'|'lesson'|'practice';durationMs:number;daily?:Record<string,number>;retries:number;targetIds:string[];step:number;order:string[];review:boolean}
export interface QuizAttempt {id:string;version:1;alphabetId:string;lessonId:string|null;createdAt:string;updatedAt:string;localDate:string;timeZone:string;sourceSessionId:string;parentAttemptId:string|null;session:QuizSession}
export interface QuizDraft {id:string;version:1;updatedAt:string;session:QuizSession}
export interface LearningData {version:1;generation?:number;profile:GuestProfile;activities:Activity[];attempts:QuizAttempt[];draft:QuizDraft|null}
export type LetterProgress={id:string;explorations:number;firstExplored:string|null;lastExplored:string|null;practiceCount:number;writtenAttempts:number;correct:number;incorrect:number;status:'not-started'|'explored'|'practiced';mastery:null}
export type LessonProgress={id:string;exploredIds:string[];percentage:number;status:'not-started'|'in-progress'|'all-steps-explored';reviewReached:boolean;last:Activity|null}
export type PracticeSession=Activity
export interface DailyActivity {date:string;learning:number;quizzes:number;practiceMs:number}
export const emptyLearning=():LearningData=>({version:1,generation:0,profile:{id:'guest',version:1,createdAt:new Date().toISOString()},activities:[],attempts:[],draft:null})
export const localDay=(date=new Date())=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
export const zone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const iso=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v
const ident=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9._:+-]{1,2000}$/.test(v)
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).every(k=>keys.includes(k))
const strings=(v:unknown):v is string[]=>Array.isArray(v)&&v.length<=200&&v.every(ident)&&new Set(v).size===v.length
const validDay=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(`${v}T12:00:00Z`))&&new Date(`${v}T12:00:00Z`).toISOString().slice(0,10)===v
const knownZones=new Set<string>()
function validZone(v:unknown){if(typeof v!=='string'||!v||v.length>99)return false;if(knownZones.has(v))return true;try{new Intl.DateTimeFormat('en',{timeZone:v});knownZones.add(v);return true}catch{return false}}
export function validSession(value:unknown):value is QuizSession {
 try{
  if(!obj(value)||!exact(value,['id','definition','config','letters','questions','index','answers','locked','startedAt','status','result','parentAttemptId']))return false
  const s=value as unknown as QuizSession
  if(!ident(s.id)||!obj(s.definition)||!obj(s.config)||!Array.isArray(s.letters)||s.letters.length<2||s.letters.length>54||!Array.isArray(s.questions)||!s.questions.length||s.questions.length>200||!obj(s.answers)||!strings(s.locked)||!Number.isInteger(s.index)||s.index<0||s.index>=s.questions.length||!Number.isFinite(s.startedAt)||s.startedAt<0||!['active','review','submitted'].includes(s.status)||s.parentAttemptId!==null&&!ident(s.parentAttemptId))return false
  if(s.definition.id!==s.config.quizId||!strings(s.definition.letterIds)||s.definition.letterIds.length!==s.letters.length||s.letters.some(l=>!s.definition.letterIds.includes(l.id)||l.alphabetId!==s.definition.alphabetId)||new Set(s.letters.map(l=>l.id)).size!==s.letters.length)return false
  // Reproduce the complete seed pool, then validate stored question/option order exactly.
  const pool=generateQuestions(s.letters,{...s.config,count:'all'}),expected=new Map(pool.map(q=>[q.id,JSON.stringify(q)]))
  if(new Set(s.questions.map(q=>q.id)).size!==s.questions.length||s.questions.some(q=>expected.get(q.id)!==JSON.stringify(q)))return false
  if(Object.entries(s.answers).some(([id,a])=>!s.questions.some(q=>q.id===id&&validAnswer(q,a)))||s.locked.some(id=>!s.questions.some(q=>q.id===id&&completeAnswer(q,s.answers[id]))))return false
  if(s.config.mode==='test'&&s.locked.length)return false
  if(s.status==='submitted'){
   if(!s.result||!Number.isFinite(s.result.submittedAt)||s.result.submittedAt<s.startedAt)return false
   const recomputed=scoreQuestions(s.questions,s.answers,{attemptId:s.id,config:s.config,startedAt:s.startedAt,submittedAt:s.result.submittedAt})
   if(JSON.stringify(recomputed)!==JSON.stringify(s.result))return false
  }else if(s.result!==null)return false
  return true
 }catch{return false}
}
export function validLearning(v:unknown):v is LearningData {
 if(!obj(v)||!exact(v,['version','generation','profile','activities','attempts','draft'])||v.version!==1||v.generation!==undefined&&(!Number.isInteger(v.generation)||Number(v.generation)<0)||!obj(v.profile)||!exact(v.profile,['id','version','createdAt'])||v.profile.id!=='guest'||v.profile.version!==1||!iso(v.profile.createdAt)||!Array.isArray(v.activities)||v.activities.length>10000||!Array.isArray(v.attempts)||v.attempts.length>1000)return false
 const base=(x:Record<string,unknown>)=>ident(x.id)&&x.version===1&&['alphabet.arabic','alphabet.english'].includes(String(x.alphabetId))&&iso(x.createdAt)&&iso(x.updatedAt)&&String(x.updatedAt)>=String(x.createdAt)&&validDay(x.localDate)&&validZone(x.timeZone)&&ident(x.sourceSessionId)&&(x.lessonId===null||ident(x.lessonId))
 if(v.activities.some(a=>!obj(a)||!exact(a,['id','version','alphabetId','letterId','lessonId','createdAt','updatedAt','localDate','timeZone','sourceSessionId','type','durationMs','daily','retries','targetIds','step','order','review'])||!base(a)||!['explore','lesson','practice'].includes(String(a.type))||(a.letterId!==null&&!ident(a.letterId))||!Number.isFinite(a.durationMs)||Number(a.durationMs)<0||Number(a.durationMs)>86400000||(a.daily!==undefined&&(!obj(a.daily)||Object.entries(a.daily).some(([day,n])=>!validDay(day)||typeof n!=='number'||!Number.isFinite(n)||n<0)||Math.abs(Object.values(a.daily).reduce<number>((n,x)=>n+Number(x),0)-Number(a.durationMs))>2))||!Number.isInteger(a.retries)||Number(a.retries)<0||!strings(a.targetIds)||!strings(a.order)||!Number.isInteger(a.step)||Number(a.step)<0||typeof a.review!=='boolean'))return false
 if(v.attempts.some(a=>!obj(a)||!exact(a,['id','version','alphabetId','lessonId','createdAt','updatedAt','localDate','timeZone','sourceSessionId','parentAttemptId','session'])||!base(a)||!validSession(a.session)||a.session.status!=='submitted'||a.id!==a.session.id||a.sourceSessionId!==a.id||a.parentAttemptId!==a.session.parentAttemptId||a.alphabetId!==a.session.definition.alphabetId||a.lessonId!==a.session.definition.lessonId))return false
 if(new Set(v.activities.map(a=>a.id)).size!==v.activities.length||new Set(v.attempts.map(a=>a.id)).size!==v.attempts.length)return false
 const ids=new Set(v.attempts.map(a=>a.id));if(v.attempts.some(a=>a.parentAttemptId&&!ids.has(a.parentAttemptId)||a.parentAttemptId===a.id))return false
 for(const attempt of v.attempts){let parent=attempt.parentAttemptId;const ancestry=new Set([attempt.id]);while(parent){if(ancestry.has(parent))return false;ancestry.add(parent);const row=v.attempts.find(a=>a.id===parent);if(!row||row.session.result!.submittedAt>attempt.session.startedAt||row.session.config.quizId!==attempt.session.config.quizId||row.session.config.type!==attempt.session.config.type||row.session.config.mode!==attempt.session.config.mode||row.session.config.seed!==attempt.session.config.seed||row.session.config.optionCount!==attempt.session.config.optionCount||attempt.session.questions.some((q:Question)=>!row.session.questions.some((p:Question)=>JSON.stringify(p)===JSON.stringify(q))))return false;parent=row.parentAttemptId}}
 if(v.draft!==null&&(!obj(v.draft)||!exact(v.draft,['id','version','updatedAt','session'])||v.draft.version!==1||!iso(v.draft.updatedAt)||!validSession(v.draft.session)||v.draft.session.status==='submitted'||v.draft.id!==v.draft.session.id||ids.has(v.draft.id)))return false
 return true
}
export function attemptRecord(session:QuizSession):QuizAttempt {const now=new Date(session.result!.submittedAt);return {id:session.id,version:1,alphabetId:session.definition.alphabetId,lessonId:session.definition.lessonId,createdAt:new Date(session.startedAt).toISOString(),updatedAt:now.toISOString(),localDate:localDay(now),timeZone:zone(),sourceSessionId:session.id,parentAttemptId:session.parentAttemptId,session:structuredClone(session)}}

export type LearningPreferences=import('../../data/repositories').Preferences
