import {createContext,useContext,useEffect,useRef,useState,useCallback} from 'react'
import type {ReactNode} from 'react'
import {useLocation} from 'react-router-dom'
import {useTranslation} from 'react-i18next'
import {useRepositories} from '../../data/repositories'
import type {LearningData,Activity} from './contracts'
import {emptyLearning} from './contracts'
import {record,validateReferences,activity,PracticeClock} from './service'
import type {CameraState} from '../camera/session'
type Value={data:LearningData;ready:boolean;warning:string;refresh:()=>Promise<void>;record:(a:Activity)=>Promise<void>;mutate:(fn:(data:LearningData)=>void)=>Promise<void>}
const Context=createContext<Value|null>(null)
export function ProgressProvider({children}:{children:ReactNode}){
 const repos=useRepositories(),[data,setData]=useState(emptyLearning),[ready,setReady]=useState(false),[warning,setWarning]=useState(''),incompatible=useRef(false),refreshVersion=useRef(0)
 const refresh=useCallback(async()=>{const version=++refreshVersion.current;try{const next=await repos.progress.learning();await validateReferences(next,repos.alphabets,repos.lessons);if(version!==refreshVersion.current)return;incompatible.current=false;setData(next);setWarning(repos.progress.status().persistence==='session'?'session':'')}catch{if(version===refreshVersion.current){incompatible.current=true;setWarning('incompatible')}}finally{if(version===refreshVersion.current)setReady(true)}},[repos])
 useEffect(()=>{void refresh();const unsubscribe=repos.progress.subscribe(()=>{void refresh()}),invalidate=()=>{refreshVersion.current++};return()=>{invalidate();unsubscribe()}},[repos,refresh])
 const mutate=useCallback(async(fn:(d:LearningData)=>void)=>{try{if(incompatible.current)throw new Error('Stored content incompatible');const result=await repos.progress.updateLearning(fn);if(result.persistence!=='local')setWarning('session');await refresh()}catch{setWarning('write');throw new Error('Learning write failed')}},[repos,refresh])
 const add=useCallback(async(a:Activity)=>{try{if(incompatible.current)return;const result=await record(repos.progress,a);if(result.persistence!=='local')setWarning('session')}catch{setWarning('write')}},[repos])
 return <Context.Provider value={{data,ready,warning,refresh,record:add,mutate}}>{children}</Context.Provider>
}
export function useProgress(){const value=useContext(Context);if(!value)throw new Error('ProgressProvider required');return value}
export function StorageWarning(){const {warning}=useProgress(),{t}=useTranslation();return warning?<aside className="storage-warning shell" role="alert">{t(`dashboard.warnings.${warning}`)}</aside>:null}
export function ExploreTracker({letterId,alphabetId,lessonId=null,step=0,order=[],review=false}:{letterId:string;alphabetId:string;lessonId?:string|null;step?:number;order?:string[];review?:boolean}){
 const {record,ready}=useProgress(),location=useLocation(),key=JSON.stringify(order)
 useEffect(()=>{if(!ready)return;if(location.key==='default'&&!window.history.state?.signlearnVisitId)window.history.replaceState({...window.history.state,signlearnVisitId:crypto.randomUUID()},'');const source=`visit.${location.key==='default'?String(window.history.state.signlearnVisitId):location.key}`;void record(activity({id:`${source}.${review?'review':letterId}`,sourceSessionId:source,type:lessonId?'lesson':'explore',letterId:review?null:letterId,alphabetId,lessonId,step,order:JSON.parse(key) as string[],review}))},[ready,record,location.key,location.pathname,location.search,letterId,alphabetId,lessonId,step,key,review]);return null
}
export function usePracticeTracking(targetId:string,lessonId:string|null){
 const progress=useProgress(),latest=useRef(progress),id=useRef(crypto.randomUUID()),clock=useRef(new PracticeClock()),targets=useRef(new Set<string>()),retries=useRef(0),started=useRef<string|null>(null),savedFingerprint=useRef('')
 useEffect(()=>{latest.current=progress},[progress])
 const persist=useCallback(()=>{const fingerprint=`${Math.round(clock.current.duration)}:${retries.current}:${[...targets.current].sort().join(',')}`;if(!started.current||clock.current.duration<=0||fingerprint===savedFingerprint.current)return;savedFingerprint.current=fingerprint;void latest.current.record(activity({id:id.current,sourceSessionId:id.current,type:'practice',alphabetId:targetId.startsWith('letter.english.')?'alphabet.english':'alphabet.arabic',letterId:targetId,lessonId,createdAt:started.current,localDate:started.current?new Date(started.current).toLocaleDateString('en-CA'):undefined,durationMs:Math.round(clock.current.duration),daily:{...clock.current.days},retries:retries.current,targetIds:[...targets.current]}))},[targetId,lessonId])
 const observer=useCallback((view:CameraState)=>{const active=view.status==='active'&&view.active&&!document.hidden;if(active){started.current??=new Date().toISOString();targets.current.add(targetId)}clock.current.set(active,performance.now());if(!active)persist()},[persist,targetId])
 useEffect(()=>{const timerClock=clock.current;const tick=setInterval(()=>{clock.current.set(!!started.current&&!document.hidden&&running.current,performance.now());persist()},5000);const hide=()=>{clock.current.set(false,performance.now());running.current=false;persist()};document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',hide);return()=>{clearInterval(tick);document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',hide);timerClock.set(false,performance.now());persist()}},[persist])
 const running=useRef(false)
 return {id:id.current,observe:(view:CameraState)=>{running.current=view.status==='active'&&view.active&&!document.hidden;observer(view)},retry:()=>{retries.current++;clock.current.set(false,performance.now());running.current=false;persist()}}
}
