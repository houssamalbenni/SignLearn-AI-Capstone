import {reference} from '../../sign-learning/references'
import {SignVisit} from '../../sign-learning/SignVisit'
import {useSignText} from '../../sign-learning/messages'
import {PreviewConvention} from '../../preview/PreviewReference'
import {ProgressIndicator} from '../../progress/widgets'
import {ExploreTracker} from '../../progress/context'
import { useState } from 'react'
import { Link,useParams } from 'react-router-dom'
import { BookOpen,Search,X,ArrowLeft,ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Loading } from '../../../components/ui/Common'
import { hasApprovedMedia } from '../../../data/educational'
import { useLearning } from '../hooks/useLearning'
import { filterLetters } from '../services/learning'
import { AlphabetCards } from '../components/AlphabetCards'
import { SignVisual } from '../components/SignVisual'
import { LetterContent } from '../components/LetterContent'

function Breadcrumbs({alphabet,letter}:{alphabet?:{slug:string;title:{ar:string;en:string}};letter?:string}){
  const {t,i18n}=useTranslation(),locale=i18n.language==='ar'?'ar':'en'
  return <nav className="learning-breadcrumbs" aria-label={t('learning.breadcrumb')}><Link to="/learn">{t('nav.learn')}</Link>{alphabet&&<><span aria-hidden="true">/</span><Link to={`/learn/${alphabet.slug}`}>{alphabet.title[locale]}</Link></>}{letter&&<><span aria-hidden="true">/</span><bdi aria-current="page">{letter}</bdi></>}</nav>
}
function ContentFailure(){const {t}=useTranslation();return <div className="shell page"><h1>{t('learning.contentError')}</h1><p>{t('learning.contentErrorHelp')}</p><Link to="/" className="button secondary">{t('common.backHome')}</Link></div>}
function MissingRoute(){const {t}=useTranslation();return <div className="shell page"><h1>{t('learning.notFound')}</h1><p>{t('learning.notFoundHelp')}</p><Link className="button primary" to="/learn">{t('learning.backLearn')}</Link></div>}
export function LearnLanding(){
  const {isPending,isError}=useLearning(),{t}=useTranslation()
  if(isPending)return <Loading/>
  if(isError)return <ContentFailure/>
  return <div className="shell learning-page"><header className="learning-intro"><span className="eyebrow"><BookOpen size={17}/>{t('learning.eyebrow')}</span><h1>{t('learning.title')}</h1><p>{t('learning.intro')}</p></header><AlphabetCards/><section className="learning-context"><h2>{t('learning.startTitle')}</h2><p>{t('learning.startText')}</p></section></div>
}
export function AlphabetLibrary(){
  const {alphabet:slug}=useParams(),{data,isPending,isError}=useLearning(),{t,i18n}=useTranslation(),{s}=useSignText()
  const [query,setQuery]=useState(''),[availability,setAvailability]=useState<'all'|'media'|'pending'>('all')
  if(isPending)return <Loading/>
  if(isError)return <ContentFailure/>
  const alphabet=data?.alphabets.find(a=>a.slug===slug)
  if(!alphabet)return <MissingRoute/>
  const locale=i18n.language==='ar'?'ar':'en',letters=data!.letters.filter(l=>l.alphabetId===alphabet.id),shown=filterLetters(letters,query,'all').filter(l=>availability==='all'||Boolean(reference(l))===(availability==='media'))
  return <div className="shell learning-page"><Breadcrumbs alphabet={alphabet}/><header className="library-heading"><div><span className="eyebrow">{t('learning.letterCount',{count:alphabet.count})}</span><h1>{alphabet.title[locale]}</h1><p>{t('learning.libraryIntro')}</p><p className="target-system">{t('learning.targetLabel')}: <strong><PreviewConvention alphabet={alphabet.slug} fallback={t(`learning.systems.${alphabet.slug}`)}/></strong></p></div><span className="library-emblem" aria-hidden="true" lang={alphabet.language}>{letters[0]?.character}</span></header><Link className="button secondary" to={`/quizzes/${alphabet.slug}`}>{t('quiz.quizShortcut')}</Link><form className="learning-search" role="search" onSubmit={e=>e.preventDefault()}><label className="learning-search-input"><span>{t('learning.search')}</span><div><Search size={18} aria-hidden="true"/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={t(`learning.searchHint.${alphabet.slug}`)}/>{query&&<button type="button" aria-label={t('learning.clearSearch')} onClick={()=>setQuery('')}><X size={18}/></button>}</div></label><label>{t('learning.filter')}<select value={availability} onChange={e=>setAvailability(e.target.value as typeof availability)}><option value="all">{t('learning.filters.all')}</option><option value="media">{t('learning.filters.media')}</option><option value="pending">{t('learning.filters.pending')}</option></select></label></form><p className="learning-results" role="status">{t('learning.results',{shown:shown.length,total:letters.length})}</p>{shown.length?<div className="letter-grid" dir={alphabet.language==='ar'?'rtl':'ltr'}>{shown.map(letter=><article className="letter-entry" key={letter.id}><Link className="letter-card" to={`/learn/${alphabet.slug}/${letter.slug}`}><SignVisual letter={letter} compact/><span className="letter-card-character" lang={alphabet.language}>{letter.character}</span><ProgressIndicator letterId={letter.id}/><span className="letter-card-name" dir={locale==='ar'?'rtl':'ltr'}>{letter.name[locale]}</span><span className="letter-card-action" dir={locale==='ar'?'rtl':'ltr'}>{s('learn')}<span aria-hidden="true">+</span></span>{hasApprovedMedia(letter)&&<span className="pill">{t('learning.mediaAvailable')}</span>}</Link>{<Link className="letter-card-practice" to={`/practice/${alphabet.slug}/${letter.slug}`}>{s('practice')}</Link>}</article>)}</div>:<div className="learning-empty"><Search size={28} aria-hidden="true"/><h2>{t('learning.empty')}</h2><p>{t('learning.emptyHelp')}</p><button className="button secondary" onClick={()=>{setQuery('');setAvailability('all')}}>{t('learning.resetFilters')}</button></div>}</div>
}
export function LetterDetails(){
  const {alphabet:slug,letter:letterSlug}=useParams(),{data,isPending,isError}=useLearning(),{t,i18n}=useTranslation(),{s}=useSignText()
  if(isPending)return <Loading/>
  if(isError)return <ContentFailure/>
  const alphabet=data?.alphabets.find(a=>a.slug===slug),letter=data?.letters.find(l=>l.alphabetId===alphabet?.id&&l.slug===letterSlug)
  if(!alphabet||!letter)return <MissingRoute/>
  const locale=i18n.language==='ar'?'ar':'en',letters=data!.letters.filter(l=>l.alphabetId===alphabet.id),index=letters.findIndex(l=>l.id===letter.id),previous=letters[index-1],next=letters[index+1]
  return <div className="shell learning-page letter-detail"><SignVisit letter={letter}/><ExploreTracker letterId={letter.id} alphabetId={alphabet.id}/><Breadcrumbs alphabet={alphabet} letter={letter.name[locale]}/><header className="letter-detail-header"><div className="letter-portrait" lang={alphabet.language} dir={alphabet.language==='ar'?'rtl':'ltr'} aria-hidden="true">{letter.character}</div><div><span className="eyebrow">{alphabet.title[locale]}</span><h1><bdi lang={alphabet.language}>{letter.character}</bdi> <span>{letter.name[locale]}</span></h1><p>{t('learning.position',{position:letter.order,total:alphabet.count})}</p><p className="target-system"><PreviewConvention alphabet={alphabet.slug} fallback={t(`learning.systems.${alphabet.slug}`)}/></p></div></header><LetterContent letter={letter}/><Link className="button secondary" to={`/quizzes/${alphabet.slug}?type=identify&focus=${letter.slug}`}>{s('test')}</Link><section className="letter-practice"><div><h2>{t(alphabet.language==='ar'?'learning.experimentTitle':'learning.englishTitle')}</h2><p>{t(alphabet.language==='ar'?'learning.experimentText':'learning.englishText')}</p></div>{alphabet.language==='ar'&&<Link className="button secondary" to="/recognition?mode=upload">{t('learning.openLab')}</Link>}{<Link className="button primary" to={`/practice/${alphabet.slug}/${letter.slug}`}>{s('practice')}</Link>}</section><nav className="letter-navigation" aria-label={t('learning.letterNavigation')}>{previous?<Link className="button secondary" rel="prev" to={`/learn/${alphabet.slug}/${previous.slug}`}><ArrowLeft size={17} aria-hidden="true"/><span>{s('previous')} <bdi>{previous.character}</bdi></span></Link>:<span/>}<Link to={`/learn/${alphabet.slug}`} className="back-alphabet">{t('learning.backAlphabet')}</Link>{next?<Link className="button secondary" rel="next" to={`/learn/${alphabet.slug}/${next.slug}`}><span>{s('next')} <bdi>{next.character}</bdi></span><ArrowRight size={17} aria-hidden="true"/></Link>:<span/>}</nav></div>
}
