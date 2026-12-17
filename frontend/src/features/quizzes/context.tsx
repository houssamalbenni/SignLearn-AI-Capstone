import {Loading} from '../../components/ui/Common'
import {createContext,useContext,useEffect,useRef,useState,useSyncExternalStore} from 'react'
import type {ReactNode} from 'react'
import {useLocation,useNavigate} from 'react-router-dom'
import {useTranslation} from 'react-i18next'
import {useProgress} from '../progress/context'
import {attemptRecord} from '../progress/contracts'
import {QuizSessions} from './session'
const Context=createContext<QuizSessions|null>(null)
export function QuizProvider({children}:{children:ReactNode}){
 const [store]=useState(()=>new QuizSessions()),[restored,setRestored]=useState(false),progress=useProgress(),hydrated=useRef(false),queue=useRef(Promise.resolve()),latest=useRef(progress),draftStamp=useRef<string|null>(null),generation=useRef(0)
 useEffect(()=>{latest.current=progress},[progress])
 useEffect(()=>{if(!progress.ready||hydrated.current)return;generation.current=progress.data.generation??0;draftStamp.current=JSON.stringify(progress.data.draft);store.restore([...progress.data.attempts.map(a=>a.session),...(progress.data.draft?[progress.data.draft.session]:[])]);hydrated.current=true;setRestored(true)},[progress.ready,progress.data,store])
 useEffect(()=>store.subscribe(()=>{if(!hydrated.current)return;const sessions=store.all();queue.current=queue.current.catch(()=>{}).then(async()=>{await latest.current.mutate(data=>{if((data.generation??0)!==generation.current)throw new Error('Learning data was reset in another tab; reload');if(data.draft&&JSON.stringify(data.draft)!==draftStamp.current&&!store.discarded.has(data.draft.id))throw new Error('Another tab changed the draft');for(const session of sessions){if(session.result&&!data.attempts.some(a=>a.id===session.id)){if(data.attempts.length>=1000)throw new Error('History capacity reached');data.attempts.push(attemptRecord(session))}}const active=sessions.find(s=>s.status!=='submitted');data.draft=active?{id:active.id,version:1,updatedAt:new Date().toISOString(),session:active}:null;draftStamp.current=JSON.stringify(data.draft)})}).catch(()=>{})}),[store])
 return <Context.Provider value={store}>{progress.ready&&restored?children:<Loading/>}</Context.Provider>
}
export function useQuizSessions(){const store=useContext(Context);if(!store)throw new Error('Quiz provider missing');useSyncExternalStore(store.subscribe,store.snapshot);return store}
export function QuizNavigationGuard(){
 const store=useQuizSessions(),location=useLocation(),navigate=useNavigate(),{t}=useTranslation(),entered=useRef<string|null>(null),approved=useRef<string|null>(null)
 const active=store.active(),allowed=active?`/quizzes/session/${active}`:null
 useEffect(()=>{
  if(!active){entered.current=null;return}
  if(location.pathname===allowed){entered.current=active;return}
  // Start publishes the session before the route commit. Arm history protection only after entering it.
  if(entered.current===active){if(approved.current===location.pathname){approved.current=null;entered.current=null}else if(!window.confirm(t('dashboard.leaveDraft')))void navigate(allowed!,{replace:true});else entered.current=null}
 },[active,allowed,location.pathname,navigate,store,t])
 useEffect(()=>{
  if(!active)return
  const unload=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''}
  const click=(event:MouseEvent)=>{
   if(location.pathname!==allowed)return;const a=(event.target as Element).closest?.('a');if(!a||a.target==='_blank'||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return
   const url=new URL(a.href,window.location.origin)
   if(url.pathname===allowed&&url.origin===window.location.origin||url.pathname===window.location.pathname&&url.hash)return
   if(!window.confirm(t('dashboard.leaveDraft'))){event.preventDefault();event.stopPropagation()}else approved.current=url.pathname
  }
  window.addEventListener('beforeunload',unload);document.addEventListener('click',click,true)
  return()=>{window.removeEventListener('beforeunload',unload);document.removeEventListener('click',click,true)}
 },[active,allowed,store,t,location.pathname])
 return null
}
