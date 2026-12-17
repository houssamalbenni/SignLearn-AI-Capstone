/** Historical pre-11.6 UI. Not mounted by App; retained for audit only. See features/sign-learning. */
import {useState} from 'react'
import {useTranslation} from 'react-i18next'
import type {Letter} from '../../data/educational'
import {futureContentReady} from './engine'
import type {FutureQuizType} from './engine'
import {ImageReference,VideoReference} from '../learning/components/LetterMedia'
import {PreviewQuizImages} from '../preview/PreviewReference'
const types=['sign-image-letter','letter-sign-image','sign-matching','video-letter'] as const
/** Separate non-persistent rehearsal: never writes a written-alphabet attempt or AI grade. */
export function VisualExercises({letters:source}:{letters:Letter[]}){
 const {t}=useTranslation(),[type,setType]=useState<FutureQuizType|null>(null),[index,setIndex]=useState(0),[answer,setAnswer]=useState<string|null>(null),[pairs,setPairs]=useState<Record<string,string>>({})
 const available=(kind:FutureQuizType)=>source.filter(l=>futureContentReady(kind,[l]))
 const eligible=(kind:FutureQuizType)=>available(kind).length>=2,letters=type?available(type).slice(0,4):[],current=letters[index%Math.max(1,letters.length)]
 const reset=()=>{setAnswer(null);setPairs({})}
 return <section className="visual-exercises panel"><h2>{t('visual.exercises')}: {t(source[0]?.alphabetId==='alphabet.arabic'?'quiz.arabic':'quiz.english')}</h2><p>{t('visual.exerciseScope')}</p><PreviewQuizImages letters={source}/><div className="visual-mode-buttons">{types.map(kind=><button className="button secondary" key={kind} disabled={!eligible(kind)} onClick={()=>{setType(kind);setIndex(0);reset()}}>{t(`quiz.future.${kind}`)}</button>)}</div>{!types.some(eligible)&&<p role="note">{t('visual.unavailable')}</p>}
 {type&&eligible(type)&&current&&<div className="visual-exercise"><h3>{t(`quiz.future.${type}`)}</h3>{type==='sign-matching'?<><div className="visual-match">{letters.map(l=><label key={l.id}><ImageReference media={l.image!} compact/><select aria-label={`${t('visual.match')} ${letters.indexOf(l)+1}`} value={pairs[l.id]??''} disabled={answer!==null} onChange={e=>setPairs(p=>({...p,[l.id]:e.target.value}))}><option value="">—</option>{letters.map(option=><option key={option.id} value={option.id}>{option.character}</option>)}</select></label>)}</div><button className="button primary" disabled={answer!==null||letters.some(l=>!pairs[l.id])} onClick={()=>setAnswer(letters.every(l=>pairs[l.id]===l.id)?'correct':'incorrect')}>{t('quiz.checkAnswer')}</button></>:<>{type==='letter-sign-image'?<p className="visual-letter">{current.character}</p>:type==='video-letter'?<VideoReference key={current.id} media={current.video!}/>:<ImageReference key={current.id} media={current.image!} enlarge/>}<div className="visual-options">{letters.map(l=><button className="button secondary" key={l.id} disabled={answer!==null} aria-label={type==='letter-sign-image'?`${t('visual.option')} ${letters.indexOf(l)+1}`:undefined} onClick={()=>setAnswer(l.id===current.id?'correct':'incorrect')}>{type==='letter-sign-image'?<ImageReference media={l.image!} compact/>:l.character}</button>)}</div></>}{answer&&<p role="status">{t(`quiz.${answer}`)}</p>}<button className="button secondary" onClick={()=>{setIndex(n=>n+1);reset()}}>{t('quiz.next')}</button></div>}
 </section>
}
