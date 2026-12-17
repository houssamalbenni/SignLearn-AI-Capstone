import {SignImage} from '../../sign-learning/references'
import {ProgressIndicator} from '../../progress/widgets'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLearning } from '../hooks/useLearning'
export function AlphabetCards(){
  const {data}=useLearning(),{t,i18n}=useTranslation(),locale=i18n.language==='ar'?'ar':'en'
  return <div className="alphabet-choices">{data?.alphabets.map(a=><article className={`alphabet-choice ${a.slug}`} key={a.id}><div className="alphabet-art" dir={a.language==='ar'?'rtl':'ltr'} lang={a.language} aria-hidden="true">{data.letters.filter(l=>l.alphabetId===a.id).slice(0,4).map(l=><SignImage key={l.id} letter={l}/>)}</div><div className="alphabet-choice-copy"><span className="eyebrow">{t('learning.letterCount',{count:a.count})}</span><h2>{a.title[locale]}</h2><p lang={locale==='ar'?'en':'ar'} dir={locale==='ar'?'ltr':'rtl'}>{a.title[locale==='ar'?'en':'ar']}</p><ProgressIndicator alphabetId={a.id}/><p className="target-system">{t(`learning.systems.${a.slug}`)}</p><p className="helper-text">{t('learning.cardAvailability')}</p><Link className="button primary" to={`/learn/${a.slug}`}>{t(`learning.explore.${a.slug}`)}<ArrowUpRight size={18} aria-hidden="true"/></Link><Link className="button secondary" to={`/learn/${a.slug}/lessons`}>{t('learning.lessons.explore')}<ArrowUpRight size={18} aria-hidden="true"/></Link><Link className="button secondary" to={`/quizzes/${a.slug}`}>{t('quiz.quizShortcut')}</Link></div></article>)}</div>
}
