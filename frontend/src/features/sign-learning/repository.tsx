import {emptyGame,validGame,awardTransitions} from '../gamification/model'
import type {GameData} from '../gamification/model'
import {useSignText} from './messages'
import {createContext,useContext,useEffect,useState} from 'react'
import type {ReactNode} from 'react'
import type {VisualQuestion,Answer} from './engine'
import {answered,kinds} from './engine'
import arabic from '../../content/letters/arabic.json'
import english from '../../content/letters/english.json'
import paths from '../../content/lessons/paths.json'
const letterIds=new Set([...arabic,...english].map(l=>l.id)),lessonIds=new Set(paths.lessons.map(l=>l.id))
export interface VisualAttempt {id:string;alphabet:'arabic'|'english';lessonId:string|null;mode:'practice'|'test';questions:VisualQuestion[];answers:Record<string,Answer>;locked:string[];index:number;startedAt:string;finishedAt:string|null;referenceVersion:1;scoreKind:'provisional-visual-reference'}
export interface SignData {version:2;game:GameData;profileId:'guest';migration:{source:'signlearn.guest.v1';legacy:'quiz-history-read-only'};explored:string[];difficult:string[];remembered:string[];completedLessons:string[];attempts:VisualAttempt[]}
export const signStorageKey='signlearn.sign-learning.v1'
export const emptySignData=():SignData=>({version:2,game:emptyGame(),profileId:'guest',migration:{source:'signlearn.guest.v1',legacy:'quiz-history-read-only'},explored:[],difficult:[],remembered:[],completedLessons:[],attempts:[]})
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const letter=(v:unknown)=>typeof v==='string'&&letterIds.has(v)&&/^letter\.(arabic|english)\.[a-z-]+$/.test(v)
const unique=(v:unknown,test:(x:unknown)=>boolean):v is string[]=>Array.isArray(v)&&v.length<=10000&&v.every(test)&&new Set(v).size===v.length
export function validSignData(v:unknown):v is SignData{
 if(!obj(v)||Object.keys(v).some(k=>!['version','game','profileId','migration','explored','difficult','remembered','completedLessons','attempts'].includes(k))||v.version!==2||!validGame(v.game)||v.profileId!=='guest'||!obj(v.migration)||Object.keys(v.migration).some(k=>!['source','legacy'].includes(k))||v.migration.source!=='signlearn.guest.v1'||v.migration.legacy!=='quiz-history-read-only'||!unique(v.explored,letter)||!unique(v.difficult,letter)||!unique(v.remembered,letter)||!unique(v.completedLessons,x=>typeof x==='string'&&lessonIds.has(x)&&/^lesson\.(arabic|english)\.\d+$/.test(x))||!Array.isArray(v.attempts)||v.attempts.length>1000)return false
 const ids=new Set<string>()
 for(const a of v.attempts){
  if(!obj(a)||Object.keys(a).some(k=>!['id','alphabet','lessonId','mode','questions','answers','locked','index','startedAt','finishedAt','referenceVersion','scoreKind'].includes(k))||typeof a.id!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(a.id)||ids.has(a.id)||!['arabic','english'].includes(String(a.alphabet))||a.lessonId!==null&&(typeof a.lessonId!=='string'||!new RegExp(`^lesson\\.${a.alphabet}\\.\\d+$`).test(a.lessonId))||!['practice','test'].includes(String(a.mode))||a.referenceVersion!==1||a.scoreKind!=='provisional-visual-reference'||!Array.isArray(a.questions)||!a.questions.length||a.questions.length>100||!obj(a.answers)||!unique(a.locked,x=>typeof x==='string'&&/^visual\.\d+\.\d+$/.test(x))||!Number.isInteger(a.index)||Number(a.index)<0||Number(a.index)>=a.questions.length||typeof a.startedAt!=='string'||!Number.isFinite(Date.parse(a.startedAt))||a.finishedAt!==null&&(typeof a.finishedAt!=='string'||!Number.isFinite(Date.parse(a.finishedAt))||a.finishedAt<a.startedAt))return false
  ids.add(a.id);const seen=new Set<string>()
  for(const value of a.questions){
   if(!obj(value))return false;const q=value as unknown as VisualQuestion
   if(Object.keys(value).some(k=>!['id','kind','signs','target','options','answer','scope','provisional'].includes(k))||typeof q.id!=='string'||!/^visual\.\d+\.\d+$/.test(q.id)||seen.has(q.id)||!kinds.includes(q.kind)||q.provisional!==true||!unique(q.scope,x=>letter(x)&&String(x).startsWith(`letter.${a.alphabet}.`))||q.scope.length<2||!Array.isArray(q.signs)||!q.signs.length||q.signs.length>4||!q.signs.every(id=>q.scope.includes(id))||new Set(q.signs).size!==q.signs.length||!unique(q.options,x=>typeof x==='string')||q.options.length<2||q.target!==null&&!q.scope.includes(q.target)||!answered(q,q.answer))return false
   if((q.kind==='identify'||q.kind==='find')&&(q.answer!==q.signs[0]&&q.kind==='identify'||q.kind==='find'&&q.answer!==q.target||q.options.some(id=>!q.scope.includes(id))))return false
   if(q.kind==='match'&&(JSON.stringify(q.answer)!==JSON.stringify(q.signs)||q.options.some(id=>!q.signs.includes(id))))return false
   if(q.kind==='boolean'&&(q.options.join('|')!=='true|false'||q.answer!==String(q.signs[0]===q.target)))return false
   if(q.kind==='sequence'&&(q.answer!==q.signs.join('|')||q.options.some(option=>option.split('|').length!==q.signs.length||option.split('|').some(id=>!q.scope.includes(id)))))return false
   seen.add(q.id)
  }
  if(Object.entries(a.answers).some(([id,answer])=>{const q=(a.questions as VisualQuestion[]).find(q=>q.id===id);return !q||!answered(q,answer as Answer)})||a.locked.some(id=>!Object.hasOwn(a.answers as Record<string,unknown>,id)))return false
 }
 return true
}
export function migrateSignData(value:unknown,game=emptyGame()):SignData{
 if(!obj(value))throw Error('Invalid sign-learning data')
 const result=value.version===1?{...value,version:2,game}:value
 if(!validSignData(result))throw Error('Unsupported sign-learning data')
 return structuredClone(result)
}
export interface SignRepository {load():Promise<SignData>;update(change:(data:SignData)=>void):Promise<SignData>;export():Promise<string>;import(raw:string):Promise<void>;warning():boolean;subscribe(fn:()=>void):()=>void}
/** Separate versioned namespace archives existing written sessions in place. Never rewrites the legacy key. */
export class LocalSignRepository implements SignRepository{
 private queue:Promise<unknown>=Promise.resolve();private memory=emptySignData();private migrationGame=emptyGame();private blocked=false;private volatile=false;private issue=false;private listeners=new Set<()=>void>()
 private storage:()=>Storage
 constructor(storage:()=>Storage=()=>window.localStorage){this.storage=storage}
 warning=()=>this.issue
 subscribe=(fn:()=>void)=>{this.listeners.add(fn);return()=>{this.listeners.delete(fn)}}
 async load(){if(this.volatile)return structuredClone(this.memory);try{const raw=this.storage().getItem(signStorageKey);if(raw){if(raw.length>8388608)throw Error('capacity');const value:unknown=JSON.parse(raw);this.memory=migrateSignData(value,this.migrationGame)}}catch{this.issue=true;this.blocked=true;this.volatile=true}return structuredClone(this.memory)}
 private async commit(change:(data:SignData)=>void,rewards:boolean){const before=await this.load(),next=structuredClone(before);change(next);if(rewards)awardTransitions(before,next);if(!validSignData(next))throw Error('Invalid sign-learning data');this.memory=next;try{if(this.blocked)throw Error('protected');const raw=JSON.stringify(next);if(raw.length>8388608)throw Error('quota');const previous=this.storage().getItem(signStorageKey);if(previous&&JSON.parse(previous).version===1&&!this.storage().getItem(signStorageKey+'.backup.v1'))this.storage().setItem(signStorageKey+'.backup.v1',previous);this.storage().setItem(signStorageKey,raw)}catch{this.issue=true;this.volatile=true}this.listeners.forEach(fn=>fn());return structuredClone(next)}
 private async write(change:(data:SignData)=>void,rewards:boolean){if(typeof navigator!=='undefined'&&navigator.locks)return navigator.locks.request('signlearn.sign-learning.write',()=>this.commit(change,rewards));const next=this.queue.catch(()=>{}).then(()=>this.commit(change,false));this.queue=next;return next}
 async update(change:(data:SignData)=>void){return this.write(change,true)}
 async export(){return JSON.stringify(await this.load(),null,2)}
 async import(raw:string){if(raw.length>8388608)throw Error('capacity');const incoming=migrateSignData(JSON.parse(raw));await this.write(data=>{for(const a of incoming.attempts){const old=data.attempts.find(x=>x.id===a.id);if(old&&JSON.stringify(old)!==JSON.stringify(a))throw Error('Conflicting attempt');if(!old)data.attempts.push(a)}for(const event of incoming.game.events){const old=data.game.events.find(e=>e.id===event.id);if(old&&JSON.stringify(old)!==JSON.stringify(event))throw Error('Conflicting reward');if(!old)data.game.events.push(event)}for(const [id,p] of Object.entries(incoming.game.practice)){if(data.game.practice[id]&&JSON.stringify(data.game.practice[id])!==JSON.stringify(p))throw Error('Conflicting practice');data.game.practice[id]=p}data.game.settings=incoming.game.settings;for(const k of ['explored','difficult','remembered','completedLessons'] as const)data[k]=[...new Set([...data[k],...incoming[k]])]},false)}
}
const defaultRepository=new LocalSignRepository()
const Context=createContext<SignRepository>(defaultRepository)
export function SignRepositoryProvider({repository,children}:{repository?:SignRepository;children:ReactNode}){const [local]=useState(()=>new LocalSignRepository());return <Context.Provider value={repository??local}>{children}</Context.Provider>}
export function useSignProgress(){const repository=useContext(Context),[data,setData]=useState(emptySignData),[ready,setReady]=useState(false);useEffect(()=>{let live=true;const refresh=()=>{void repository.load().then(value=>{if(live){setData(value);setReady(true)}})};refresh();const off=repository.subscribe(refresh);window.addEventListener('storage',refresh);return()=>{live=false;off();window.removeEventListener('storage',refresh)}},[repository]);return {data,ready,repository,warning:repository.warning(),update:(fn:(d:SignData)=>void)=>repository.update(fn)}}

export function SignStorageWarning(){const {warning}=useSignProgress(),{s}=useSignText();return warning?<p role="alert" className="shell storage-warning">{s('storageWarning')}</p>:null}
