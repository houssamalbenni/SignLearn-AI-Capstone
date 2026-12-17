import {canonicalModelId} from '../features/recognition/modelIds'
import {emptyLearning,validLearning} from '../features/progress/contracts'
import type {LearningData} from '../features/progress/contracts'
import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import { validateEducation } from './educational'
import type { Alphabet,Letter,LetterMapping } from './educational'
import { validateLessons } from './lessons'
import type { Lesson } from './lessons'
export type { Lesson } from './lessons'
export type { Alphabet,Letter,LetterMapping } from './educational'
export type Language = 'en' | 'ar'
interface LegacyAlphabet { id:string; language:Language; title:string; asset:string }
interface LegacyLesson { id:string; alphabetId:string; title:string; asset:string }
interface LegacyQuiz { id:string; lessonId:string; title:string }
export type Quiz=import('../features/quizzes/engine').QuizDefinition
export interface Progress { id:string; contentId:string; completed:boolean; updatedAt:string }
export interface QuizResult { id:string; quizId:string; score:number; total:number; updatedAt:string }
export type ActiveModelId='arabic-yolov8n'|'arabic-yolo11s-main'|'arabic-original-yolo11s'|'english-asl-yolov8n'
export interface Preferences { language:Language; reducedMotion:boolean; webcamModel?:ActiveModelId; uploadModel?:ActiveModelId }
export interface AlphabetRepository { list():Promise<Alphabet[]>; letters(alphabetId:string):Promise<Letter[]>; letter(alphabetId:string,slug:string):Promise<Letter|null>; mappings(letterId:string):Promise<LetterMapping[]> }
export interface LessonRepository { list(alphabetId?:string):Promise<Lesson[]> }
export interface QuizRepository { list():Promise<Quiz[]> }
export interface ProgressRepository { list():Promise<Progress[]>; save(value:Progress):Promise<WriteResult>; results():Promise<QuizResult[]>; saveResult(value:QuizResult):Promise<WriteResult>; learning():Promise<LearningData>; updateLearning(change:(data:LearningData)=>void):Promise<WriteResult>; subscribe(listener:()=>void):()=>void; status():WriteResult }
export interface PreferencesRepository { get():Promise<Preferences>; save(value:Preferences):Promise<WriteResult> }
export type StorageIssue='corrupted'|'future_version'|'unavailable'|'quota'|'conflict'
export interface WriteResult { persistence:'local'|'session'; issues:StorageIssue[] }
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-z][a-z0-9._-]{0,99}$/.test(v)
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const text=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=500
const date=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(v)&&Number.isFinite(Date.parse(v))
const asset=(v:unknown)=>typeof v==='string'&&/^\/content\/[a-zA-Z0-9/_-]+\.(png|jpg|webp|mp4|webm)$/.test(v)
export function validateCatalog(v:unknown):{alphabets:LegacyAlphabet[];lessons:LegacyLesson[];quizzes:LegacyQuiz[]} {
  if(!object(v)||!Array.isArray(v.alphabets)||!Array.isArray(v.lessons)||!Array.isArray(v.quizzes))throw new Error('Invalid content catalog')
  const seen=new Set<string>()
  for(const [kind,items] of Object.entries(v)) {if(!['alphabets','lessons','quizzes'].includes(kind))throw new Error('Unknown content collection');for(const item of items as unknown[]){
    if(!object(item)||!id(item.id)||seen.has(item.id)||!text(item.title))throw new Error('Invalid content record')
    seen.add(item.id)
    if(kind==='alphabets'&&(!['en','ar'].includes(String(item.language))||!asset(item.asset)))throw new Error('Invalid alphabet')
    if(kind==='lessons'&&(!id(item.alphabetId)||!asset(item.asset)))throw new Error('Invalid lesson')
    if(kind==='quizzes'&&!id(item.lessonId))throw new Error('Invalid quiz')
  }}
  const alphabets=v.alphabets as LegacyAlphabet[], lessons=v.lessons as LegacyLesson[], quizzes=v.quizzes as LegacyQuiz[]
  if(lessons.some(x=>!alphabets.some(a=>a.id===x.alphabetId))||quizzes.some(x=>!lessons.some(a=>a.id===x.lessonId)))throw new Error('Dangling content reference')
  return structuredClone(v) as unknown as {alphabets:LegacyAlphabet[];lessons:LegacyLesson[];quizzes:LegacyQuiz[]}
}
interface GuestData { preferences:Preferences; progress:Progress[]; results:QuizResult[]; learning?:LearningData }
const defaults=():GuestData=>({preferences:{language:'en',reducedMotion:false},progress:[],results:[]})
export const storageKey='signlearn.guest.v1'
export function validProgress(v:unknown):v is Progress {return object(v)&&id(v.id)&&id(v.contentId)&&typeof v.completed==='boolean'&&date(v.updatedAt)&&Object.keys(v).every(k=>['id','contentId','completed','updatedAt'].includes(k))}
export function validResult(v:unknown):v is QuizResult {return object(v)&&id(v.id)&&id(v.quizId)&&Number.isInteger(v.total)&&Number(v.total)>0&&Number.isInteger(v.score)&&Number(v.score)>=0&&Number(v.score)<=Number(v.total)&&date(v.updatedAt)&&Object.keys(v).every(k=>['id','quizId','score','total','updatedAt'].includes(k))}
export function validData(v:unknown):v is GuestData {return object(v)&&object(v.preferences)&&['en','ar'].includes(String(v.preferences.language))&&typeof v.preferences.reducedMotion==='boolean'&&Object.keys(v.preferences).every(k=>['language','reducedMotion','webcamModel','uploadModel'].includes(k))&&['webcamModel','uploadModel'].every(k=>v.preferences && object(v.preferences)&&(v.preferences[k]===undefined||['arabic-yolov8n','arabic-yolo11s-main','arabic-original-yolo11s','english-asl-yolov8n'].includes(canonicalModelId(String(v.preferences[k])))))&&Array.isArray(v.progress)&&v.progress.length<=2000&&v.progress.every(validProgress)&&new Set(v.progress.map(x=>x.id)).size===v.progress.length&&Array.isArray(v.results)&&v.results.length<=100&&v.results.every(validResult)&&new Set(v.results.map(x=>x.id)).size===v.results.length&&(v.learning===undefined||validLearning(v.learning))&&Object.keys(v).every(k=>['preferences','progress','results','learning'].includes(k))}
export class GuestStorage {
  private memory=defaults(); private blocked=false; private volatile=false
  readonly issues:StorageIssue[]=[]
  private listeners=new Set<()=>void>(); private last:WriteResult={persistence:'local',issues:[]}
  subscribe=(fn:()=>void)=>{this.listeners.add(fn);return()=>{this.listeners.delete(fn)}}
  refresh=()=>{this.listeners.forEach(fn=>fn())}
  status=()=>({...this.last,issues:[...this.issues]})
  private storage:()=>Storage
  constructor(storage:()=>Storage=()=>window.localStorage){this.storage=storage}
  read():GuestData {
    if(this.volatile)return structuredClone(this.memory)
    try{const raw=this.storage().getItem(storageKey);if(!raw)return structuredClone(this.memory)
      if(raw.length>8388608)throw new Error('Corrupt oversized storage')
      const envelope:unknown=JSON.parse(raw)
      if(!object(envelope)||!Number.isInteger(envelope.version))throw new Error('Corrupt envelope')
      if(Number(envelope.version)>3){this.blocked=true;this.note('future_version');this.last={persistence:'session',issues:[...this.issues]};return structuredClone(this.memory)}
      // Version 0 had the same data payload without an explicit guest identifier.
      if(![0,1,2,3].includes(Number(envelope.version))||Number(envelope.version)>=1&&envelope.profileId!=='guest'||!validData(envelope.data))throw new Error('Corrupt guest data')
      this.memory=structuredClone(envelope.data);for(const key of ['webcamModel','uploadModel'] as const){const id=this.memory.preferences[key];if(id)this.memory.preferences[key]=canonicalModelId(id) as ActiveModelId}return structuredClone(this.memory)
    }catch(error){const corrupt=error instanceof SyntaxError||error instanceof Error&&error.message.startsWith('Corrupt');if(corrupt){this.blocked=true;this.volatile=true}this.note(corrupt?'corrupted':'unavailable');this.last={persistence:'session',issues:[...this.issues]};return structuredClone(this.memory)}
  }
  write(data:GuestData):WriteResult {if(!validData(data))throw new Error('Invalid guest data');data=structuredClone(data);for(const key of ['webcamModel','uploadModel'] as const){const value=data.preferences[key];if(value)data.preferences[key]=canonicalModelId(value) as ActiveModelId}this.memory=structuredClone(data);if(this.blocked){this.volatile=true;this.last={persistence:'session',issues:[...this.issues]};this.refresh();return this.last}
    try{const serialized=JSON.stringify({version:3,profileId:'guest',data});if(serialized.length>8388608)throw new DOMException('Learning capacity exceeded','QuotaExceededError');this.storage().setItem(storageKey,serialized);this.volatile=false}catch(error){this.volatile=true;this.note(error instanceof DOMException&&error.name==='QuotaExceededError'?'quota':'unavailable')}
    this.last={persistence:this.volatile?'session':'local',issues:[...this.issues]};this.refresh();return this.last
  }
  private note(issue:StorageIssue){if(!this.issues.includes(issue))this.issues.push(issue)}
  sessionOnly(data:GuestData){this.blocked=true;this.note('conflict');return this.write(data)}
  // Compatibility bridge for the pre-Phase5 language preference; centralized here only.
  language():Language {try{if(this.storage().getItem(storageKey)!==null)return this.read().preferences.language;const value=this.storage().getItem('signlearn.language');if(value==='en'||value==='ar')return value}catch{/* memory fallback */}return this.read().preferences.language}
  setLanguage(language:Language){const data=this.read();data.preferences.language=language;this.write(data);try{this.storage().setItem('signlearn.language',language)}catch{/* already has memory fallback */}}
}
export class LocalAlphabetRepository implements AlphabetRepository {
  private content:unknown
  constructor(content?:unknown){this.content=content}
  private async read(){
    if(this.content===undefined)this.content=(await import('./educationalCatalog')).bundledEducation
    return validateEducation(this.content)
  }
  async list(){return (await this.read()).alphabets}
  async letters(alphabetId:string){return (await this.read()).letters.filter(l=>l.alphabetId===alphabetId).sort((a,b)=>a.order-b.order)}
  async letter(alphabetId:string,slug:string){return (await this.letters(alphabetId)).find(l=>l.slug===slug)??null}
  async mappings(letterId:string){return (await this.read()).mappings.filter(m=>m.letterId===letterId)}
}
export class LocalLessonRepository implements LessonRepository {
 private content:unknown;private alphabets:AlphabetRepository
 constructor(content?:unknown,alphabets:AlphabetRepository=new LocalAlphabetRepository()){this.content=content;this.alphabets=alphabets}
 async list(alphabetId?:string){
  if(this.content===undefined)this.content=(await import('../content/lessons/paths.json')).default
  const alphabets=await this.alphabets.list(),letters=(await Promise.all(alphabets.map(a=>this.alphabets.letters(a.id)))).flat()
  return validateLessons(this.content,alphabets,letters).filter(l=>alphabetId===undefined||l.alphabetId===alphabetId)
 }
}
export class LocalQuizRepository implements QuizRepository {
 private alphabets:AlphabetRepository;private lessons:LessonRepository
 constructor(alphabets:AlphabetRepository=new LocalAlphabetRepository(),lessons:LessonRepository=new LocalLessonRepository(undefined,alphabets)){this.alphabets=alphabets;this.lessons=lessons}
 async list(){const alphabets=await this.alphabets.list(),letters=(await Promise.all(alphabets.map(a=>this.alphabets.letters(a.id)))).flat(),lessons=await this.lessons.list();return (await import('./quizzes')).quizDefinitions(alphabets,letters,lessons)}
}
export class LocalProgressRepository implements ProgressRepository {
  private store:GuestStorage
  constructor(store:GuestStorage){this.store=store}
  subscribe=(fn:()=>void)=>this.store.subscribe(fn)
  status=()=>this.store.status()
  async learning(){return this.store.read().learning??emptyLearning()}
  async updateLearning(change:(data:LearningData)=>void){
    const commit=()=>{const data=this.store.read(),learning=structuredClone(data.learning??emptyLearning());change(learning);if(!validLearning(learning))throw new Error('Invalid learning data');data.learning=learning;return this.store.write(data)}
    // Same-origin tabs serialize read/modify/write; fallback is explicit session-only, never a false durable claim.
    if(typeof navigator!=='undefined'&&navigator.locks)return navigator.locks.request('signlearn.guest.write',commit)
    const data=this.store.read(),learning=structuredClone(data.learning??emptyLearning());change(learning);if(!validLearning(learning))throw new Error('Invalid learning data');data.learning=learning;return this.store.sessionOnly(data)
  }
  async list(){return this.store.read().progress}
  async results(){return this.store.read().results}
  async save(value:Progress){if(!validProgress(value))throw new Error('Invalid progress');const data=this.store.read();data.progress=[...data.progress.filter(x=>x.id!==value.id),structuredClone(value)];return this.store.write(data)}
  async saveResult(value:QuizResult){if(!validResult(value))throw new Error('Invalid result');const data=this.store.read();data.results=[...data.results.filter(x=>x.id!==value.id),structuredClone(value)];return this.store.write(data)}
}
export class LocalPreferencesRepository implements PreferencesRepository {private store:GuestStorage;constructor(store:GuestStorage){this.store=store}async get(){return this.store.read().preferences}async save(value:Preferences){const data=this.store.read();data.preferences=value;return this.store.write(data)}}
export const guestStorage=new GuestStorage()
if(typeof window!=='undefined')window.addEventListener('storage',event=>{if(event.key===storageKey)guestStorage.refresh()})
export function createRepositories(store=guestStorage){const alphabets=new LocalAlphabetRepository(),lessons=new LocalLessonRepository(undefined,alphabets);return {alphabets,lessons,quizzes:new LocalQuizRepository(alphabets,lessons),progress:new LocalProgressRepository(store),preferences:new LocalPreferencesRepository(store)}}
export type Repositories={alphabets:AlphabetRepository;lessons:LessonRepository;quizzes:QuizRepository;progress:ProgressRepository;preferences:PreferencesRepository}
const Context=createContext<Repositories>(createRepositories())
export function RepositoryProvider({repositories,children}:{repositories:Repositories;children:ReactNode}){return <Context.Provider value={repositories}>{children}</Context.Provider>}
export function useRepositories(){return useContext(Context)}
