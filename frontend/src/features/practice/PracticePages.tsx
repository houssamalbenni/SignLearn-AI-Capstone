import {MentorFeedback} from './MentorFeedback'
import {emptyGeometry} from '../hand-geometry/geometry'
import type {GeometryState} from '../hand-geometry/geometry'
import {PracticeCompletion} from '../gamification/components'
import {SignImage} from '../sign-learning/references'
import {PreviewConvention,PreviewPracticeNote} from '../preview/PreviewReference'
import {useSignText} from '../sign-learning/messages'
import {SignVisual} from '../learning/components/SignVisual'
import {usePracticeTracking} from '../progress/context'
import {memo,useCallback,useRef,useState} from 'react'
import {Link,useParams} from 'react-router-dom'
import {useTranslation} from 'react-i18next'
import {Loading} from '../../components/ui/Common'
import {useLearning} from '../learning/hooks/useLearning'
import {useLessons} from '../lessons/useLessons'
import {LetterContent} from '../learning/components/LetterContent'
import {LiveCamera} from '../camera/LiveCamera'
import {ImageRecognitionLab} from '../recognition/RecognitionLab'
import type {CameraState} from '../camera/session'
import type {Letter} from '../../data/educational'
import type {Lesson} from '../../data/lessons'
import {recognitionState,scopedObservation} from './state'
import {productionAssessmentEnabled} from './assessment'

function EnglishPracticeIntro(){const {t}=useTranslation();return <section className="panel practice-unavailable"><h2>{t('practice.english')}</h2><p>{t('recognitionAlphabet.experimental')}</p><Link className="button primary" to="/practice/english/a">{t('practice.shortcut')}</Link> <Link className="button secondary" to="/learn/english">{t('practice.englishLessons')}</Link></section>}
function Missing({error=false}:{error?:boolean}){const {t}=useTranslation();return <div className="shell learning-page"><h1>{t(error?'learning.contentError':'practice.notFound')}</h1><Link to="/practice" className="button secondary">{t('practice.back')}</Link></div>}
export function PracticeLanding(){
 const education=useLearning(),lessons=useLessons(),{t,i18n}=useTranslation(),locale=i18n.language==='ar'?'ar':'en'
 if(education.isPending||lessons.isPending)return <Loading/>
 if(education.isError||lessons.isError)return <Missing error/>
 return <div className="shell learning-page practice-landing"><header className="learning-intro"><span className="eyebrow">{t('practice.experimental')}</span><h1>{t('practice.title')}</h1><p>{t('practice.intro')}</p><div className="practice-jump-actions"><a className="button primary" href="#practice-letters">{t('quiz.practiceLetter')}</a><a className="button secondary" href="#practice-lessons">{t('quiz.practiceLesson')}</a></div></header><section aria-labelledby="practice-letters"><h2 id="practice-letters">{t('practice.choose')}</h2><p>{t('practice.targetNote')}</p><div className="letter-grid practice-targets" dir="rtl">{education.data!.letters.filter(l=>l.alphabetId==='alphabet.arabic').map(l=><Link key={l.id} className="letter-card" to={`/practice/${l.alphabetId==='alphabet.english'?'english':'arabic'}/${l.slug}`}><SignImage letter={l}/><bdi className="letter-card-character" lang={l.alphabetId==='alphabet.english'?'en':'ar'}>{l.character}</bdi><span>{l.name[locale]}</span></Link>)}</div></section><section className="practice-lessons" id="practice-lessons"><h2>{t('practice.fromLesson')}</h2><div className="practice-lesson-links">{lessons.data!.filter(l=>l.alphabetId==='alphabet.arabic').map(l=><Link className="button secondary" key={l.id} to={`/practice/arabic/lessons/${l.slug}`}>{l.title[locale]}</Link>)}</div></section><EnglishPracticeIntro/><section className="english-practice-targets"><h2>{t('recognitionAlphabet.englishTargets')}</h2><div className="letter-grid practice-targets" dir="ltr">{education.data!.letters.filter(l=>l.alphabetId==='alphabet.english').map(l=><Link key={l.id} className="letter-card" to={`/practice/english/${l.slug}`}><SignImage letter={l}/><bdi className="letter-card-character" lang="en">{l.character}</bdi><span>{l.name[locale]}</span>{l.movement==='motion'&&<small>J / Z · {t('models.motion')}</small>}</Link>)}</div><h2>{t('recognitionAlphabet.englishLessonTargets')}</h2><div className="practice-lesson-links">{lessons.data!.filter(l=>l.alphabetId==='alphabet.english').map(l=><Link className="button secondary" key={l.id} to={`/practice/english/lessons/${l.slug}`}>{l.title[locale]}</Link>)}</div></section><section className="panel"><h2>{t('nav.lab')}</h2><p>{t('practice.labNote')}</p><Link className="button secondary" to="/recognition">{t('learning.openLab')}</Link></section></div>
}
export function GuidedPractice(){
 const params=useParams(),education=useLearning(),lessons=useLessons()
 if(education.isPending||lessons.isPending)return <Loading/>
 if(education.isError||lessons.isError)return <Missing error/>
 if(!['arabic','english'].includes(params.alphabet??''))return <Missing/>
 const alphabet=params.alphabet as 'arabic'|'english'
 const letters=education.data!.letters.filter(l=>l.alphabetId===`alphabet.${alphabet}`),lesson=params.lesson?lessons.data!.find(l=>l.alphabetId===`alphabet.${alphabet}`&&l.slug===params.lesson):undefined
 if(params.lesson&&!lesson)return <Missing/>
 const sequence=lesson?lesson.letterIds.map(id=>letters.find(l=>l.id===id)!):letters
 const target=lesson?sequence[0]:sequence.find(l=>l.slug===params.letter)
 if(!target)return <Missing/>
 const origin=lesson??lessons.data!.find(l=>l.letterIds.includes(target.id))
 return <PracticeSession key={lesson?.id??target.id} sequence={sequence} initial={target} lesson={lesson} origin={origin}/>
}

/** Reference content does not depend on per-frame observations. */
const PracticeReference=memo(function PracticeReference({target,alphabet}:{target:Letter;alphabet:'arabic'|'english'}){
 const {t,i18n}=useTranslation(),locale=i18n.language==='ar'?'ar':'en',language=alphabet==='english'?'en':'ar'
 const {s}=useSignText(),[showReference,setShowReference]=useState(true)
 return <aside className="practice-target panel"><span className="eyebrow">{t('practice.target')}</span><div className="practice-target-heading"><bdi lang={language} className="practice-glyph">{target.character}</bdi><div><h2 data-testid="practice-target-name">{target.name[locale]}</h2><p lang="en" dir="ltr">{target.name.en}</p></div></div><p className="target-system"><PreviewConvention alphabet={alphabet} fallback={t(`learning.systems.${alphabet}`)}/></p><button className="text-button" aria-expanded={showReference} onClick={()=>setShowReference(v=>!v)}>{s(showReference?'hideReference':'showReference')}</button>{showReference&&<div className="practice-target-visual"><SignVisual key={target.id} letter={target}/></div>}<details className="practice-reference"><summary>{t('practice.reference')}</summary><LetterContent key={target.id} letter={target}/></details><p className="helper-text"><PreviewPracticeNote fallback={t('practice.referenceNote')}/></p><Link to={`/learn/${alphabet}/${target.slug}`}>{t('learning.viewLetter')}</Link></aside>
})

function PracticeSession({sequence,initial,lesson,origin}:{sequence:Letter[];initial:Letter;lesson?:Lesson;origin?:Lesson}){
 const {t,i18n}=useTranslation(),locale=i18n.language==='ar'?'ar':'en'
 const [index,setIndex]=useState(()=>sequence.findIndex(l=>l.id===initial.id)),[generation,setGeneration]=useState(0),[finished,setFinished]=useState(false)
 const [observation,setObservation]=useState<{scope:string;view:CameraState}|null>(null)
 const [geometryObservation,setGeometryObservation]=useState<{scope:string;geometry:GeometryState}|null>(null)
 const [practiceMode,setPracticeMode]=useState<'camera'|'upload'>('camera')
 const alphabet=initial.alphabetId==='alphabet.english'?'english':'arabic',language=alphabet==='english'?'en':'ar'
 const target=sequence[index]!,scope=`${lesson?.id??'letter'}:${target.id}:${generation}`,view=scopedObservation(scope,observation),state=recognitionState(view,finished)
 const tracking=usePracticeTracking(target.id,lesson?.id??null),trackingObserver=useRef(tracking.observe)
 trackingObserver.current=tracking.observe
 const observeCamera=useCallback((value:CameraState)=>{trackingObserver.current(value);setObservation({scope,view:value})},[scope])
 const observeGeometry=useCallback((geometry:GeometryState)=>setGeometryObservation({scope,geometry}),[scope])
 const demo=import.meta.env.DEV&&new URLSearchParams(location.search).get('demo')==='1'
 const geometry=geometryObservation?.scope===scope?geometryObservation.geometry:emptyGeometry()
 function retry(){tracking.retry();setGeneration(n=>n+1)}
 function move(n:number){setIndex(Math.max(0,Math.min(sequence.length-1,n)));setGeneration(g=>g+1)}
 function restart(){setFinished(false);setIndex(0);setGeneration(n=>n+1)}
 const originUrl=origin?`/learn/${alphabet}/lessons/${origin.slug}`:`/learn/${alphabet}/lessons`
 return <div className={`shell learning-page practice-session ${demo?'demo-session':''}`} data-testid="practice-session" data-target-id={target.id} data-recognition-state={state} data-assessment-state="assessment_unavailable" data-grading-enabled={productionAssessmentEnabled}>
  <nav className="lesson-topbar" aria-label={t('practice.navigation')}><Link to="/practice">{t('practice.exit')}</Link><Link to={originUrl}>{t('practice.returnLesson')}</Link></nav>
  {demo&&<div className="demo-input-badge">CONTROLLED VIRTUAL CAMERA | REAL YOLO INFERENCE | DEMO INPUTS</div>}<header className="practice-heading"><span className="eyebrow">{t('practice.experimental')}</span><h1>{demo?(alphabet==='english'?'English AI Recognition':'Arabic AI Recognition'):finished?t('practice.review'):t('practice.sessionTitle')}</h1>{lesson&&<p>{lesson.title[locale]} · {t('learning.lessons.step',{current:index+1,total:sequence.length})}</p>}<p className="helper-text">{t('practice.targetNote')}</p></header>
  {finished?<section className="panel practice-review"><h2>{t('practice.sessionFinished')}</h2><p>{t('practice.noScore')}</p><div className="review-letter-grid" dir={language==='ar'?'rtl':'ltr'}>{sequence.map(l=><Link key={l.id} to={`/practice/${l.alphabetId==='alphabet.english'?'english':'arabic'}/${l.slug}`} className="letter-card"><SignImage letter={l}/><bdi className="letter-card-character" lang={l.alphabetId==='alphabet.english'?'en':'ar'}>{l.character}</bdi><span>{l.name[locale]}</span></Link>)}</div><div className="lesson-review-actions"><button className="button primary" onClick={restart}>{t('practice.restart')}</button><Link to={originUrl}>{t('practice.returnLesson')}</Link><Link to={`/learn/${alphabet}`}>{t('learning.backAlphabet')}</Link></div></section>:<>
   <div className="practice-workspace"><PracticeReference key={target.id} target={target} alphabet={alphabet}/>
   <section className="practice-recognition" aria-label={t('practice.live')}>{alphabet==='english'&&target.movement!=='motion'&&<div className="recognition-modes" role="group" aria-label={t('camera.modeChooser')}><button className="button secondary" aria-pressed={practiceMode==='camera'} onClick={()=>{tracking.retry();setPracticeMode('camera');setGeneration(g=>g+1)}}>{t('camera.liveMode')}</button><button className="button secondary" aria-pressed={practiceMode==='upload'} onClick={()=>{tracking.retry();setPracticeMode('upload');setGeneration(g=>g+1)}}>{t('camera.uploadMode')}</button></div>}{practiceMode==='camera'&&target.movement!=='motion'&&<MentorFeedback targetId={target.id} targetLabel={`${target.character} - ${target.name[locale]}`} view={view} geometry={geometry} onRetry={retry}/>}<div className="practice-feedback panel" role="status" data-testid="practice-feedback"><span className="eyebrow">{t('practice.currentState')}</span><h2>{practiceMode==='upload'?t('recognitionAlphabet.uploadPractice'):t(`practice.states.${state}`)}</h2><p>{t('practice.assessmentUnavailable')}</p></div>{practiceMode==='upload'?<ImageRecognitionLab key={scope} alphabet={alphabet} embedded/>:<LiveCamera key={scope} alphabet={alphabet} embedded motion={alphabet==='english'&&(target.slug==='j'||target.slug==='z')?target.slug:undefined} onGeometry={observeGeometry} onState={observeCamera}/>}</section></div>
   <PracticeCompletion sessionId={tracking.id}/><div className="practice-actions"><button className="button secondary" onClick={retry}>{t('practice.retry')}</button>{lesson&&<button className="button secondary" onClick={restart}>{t('practice.restart')}</button>}</div>
   <nav className="practice-navigation" aria-label={t('learning.letterNavigation')}>{lesson?<button className="button secondary" disabled={index===0} onClick={()=>move(index-1)}>{t('learning.lessons.previous')}</button>:index>0?<Link className="button secondary" to={`/practice/${alphabet}/${sequence[index-1]!.slug}`}>{t('learning.lessons.previous')}</Link>:<span/>}<Link to={`/learn/${alphabet}`}>{t('learning.backAlphabet')}</Link>{lesson?(index===sequence.length-1?<button className="button primary" onClick={()=>{setFinished(true);retry()}}>{t('practice.finish')}</button>:<button className="button primary" onClick={()=>move(index+1)}>{t('learning.lessons.next')}</button>):index<sequence.length-1?<Link className="button primary" to={`/practice/${alphabet}/${sequence[index+1]!.slug}`}>{t('learning.lessons.next')}</Link>:<span/>}</nav>
   <p className="helper-text">{t('practice.resetNotice')}</p><details className="lesson-secondary"><summary>{t('practice.assessmentDetails')}</summary><p>{t('practice.eligibility')}</p><p>{t('practice.confidenceNote')}</p></details>
  </>}
 </div>
}
