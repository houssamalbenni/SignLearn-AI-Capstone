import type {QuizDefinition,QuizConfig,Question,Answer,WrittenQuizResult} from './engine'
import {generateQuestions,scoreQuestions,validAnswer,completeAnswer} from './engine'
import type {Letter} from '../../data/educational'
export interface QuizSession {id:string;definition:QuizDefinition;config:QuizConfig;letters:Letter[];questions:Question[];index:number;answers:Record<string,Answer>;locked:string[];startedAt:number;status:'active'|'review'|'submitted';result:WrittenQuizResult|null;parentAttemptId:string|null}
/** Central memory-only attempt controller. No localStorage or ProgressRepository writes. */
export class QuizSessions {
 readonly discarded=new Set<string>()
 private sessions=new Map<string,QuizSession>();private listeners=new Set<()=>void>();private revision=0
 subscribe=(listener:()=>void)=>{this.listeners.add(listener);return()=>{this.listeners.delete(listener)}}
 snapshot=()=>this.revision
 private emit(){this.revision++;this.listeners.forEach(fn=>fn())}
 get(id:string){const s=this.sessions.get(id);return s?structuredClone(s):null}
 all(){return [...this.sessions.values()].map(s=>structuredClone(s))}
 restore(values:QuizSession[]){for(const s of values)this.sessions.set(s.id,structuredClone(s));this.emit()}
 active(){return [...this.sessions.values()].find(s=>s.status!=='submitted')?.id??null}
 start(definition:QuizDefinition,letters:Letter[],config:QuizConfig,questions?:Question[],parentAttemptId:string|null=null){
  const active=this.active();if(active)return active
  if(config.quizId!==definition.id||!definition.types.includes(config.type)||letters.length!==definition.letterIds.length||new Set(letters.map(l=>l.id)).size!==letters.length||letters.some(l=>!definition.letterIds.includes(l.id)||l.alphabetId!==definition.alphabetId))throw new Error('Invalid quiz scope')
  const generated=questions?structuredClone(questions):generateQuestions(letters,config)
  if(!generated.length||new Set(generated.map(q=>q.id)).size!==generated.length)throw new Error('No valid quiz questions')
  const id=crypto.randomUUID(),session:QuizSession={id,definition:structuredClone(definition),config:structuredClone(config),letters:structuredClone(letters),questions:generated,index:0,answers:{},locked:[],startedAt:Date.now(),status:'active',result:null,parentAttemptId}
  // Bound memory without evicting active sessions; only old submitted attempts are removed.
  if(this.sessions.size>=20){const old=[...this.sessions.values()].find(s=>s.status==='submitted');if(old)this.sessions.delete(old.id);else throw new Error('Too many active sessions')}
  this.sessions.set(id,session);this.emit();return id
 }
 answer(id:string,answer:Answer){const s=this.sessions.get(id);if(!s||s.status==='submitted')return;const q=s.questions[s.index]!;if(s.locked.includes(q.id)||!validAnswer(q,answer))return;s.answers[q.id]=structuredClone(answer);this.emit()}
 lock(id:string){const s=this.sessions.get(id);if(!s||s.status==='submitted'||s.config.mode!=='practice')return;const q=s.questions[s.index]!;if(!completeAnswer(q,s.answers[q.id])||s.locked.includes(q.id))return;s.locked.push(q.id);this.emit()}
 move(id:string,index:number){const s=this.sessions.get(id);if(!s||s.status==='submitted')return;if(s.config.mode==='practice'&&!s.locked.includes(s.questions[s.index]!.id))return;s.index=Math.max(0,Math.min(s.questions.length-1,index));s.status='active';this.emit()}
 review(id:string){const s=this.sessions.get(id);if(!s||s.status==='submitted')return;if(s.config.mode==='practice'&&s.locked.length!==s.questions.length)return;s.status='review';this.emit()}
 submit(id:string,confirmUnanswered=false){const s=this.sessions.get(id);if(!s)return null;if(s.result)return structuredClone(s.result);if(s.status!=='review')return null;if(!confirmUnanswered&&s.questions.some(q=>!completeAnswer(q,s.answers[q.id])))return null;s.result=scoreQuestions(s.questions,s.answers,{attemptId:s.id,config:s.config,startedAt:s.startedAt,submittedAt:Date.now()});s.status='submitted';this.emit();return structuredClone(s.result)}
 retry(id:string,mistakes=false){const s=this.sessions.get(id);if(!s?.result)return null;const questions=mistakes?s.questions.filter(q=>s.result!.questions.find(r=>r.questionId===q.id)!.outcome!=='correct'):s.questions;if(!questions.length)return null;return this.start(s.definition,s.letters,{...s.config,count:questions.length},questions,s.id)}
 discard(id:string){this.discarded.add(id);this.sessions.delete(id);this.emit()}
}
/** Phase 10 handoff only. Rich result-to-storage migration must be validated before wiring this sink. */
export interface QuizResultSink {record(result:WrittenQuizResult):Promise<void>}
