import { useTranslation } from 'react-i18next'
import type { Letter } from '../../../data/educational'
import { hasApprovedMedia,hasInstructionalContent } from '../../../data/educational'
import { LetterMedia } from './LetterMedia'
import {previewImages} from '../../preview/data'
import {PreviewReference} from '../../preview/PreviewReference'
export function LetterContent({letter}:{letter:Letter}){
 const {t,i18n}=useTranslation(),locale=i18n.language==='ar'?'ar':'en',media=hasApprovedMedia(letter),instructions=hasInstructionalContent(letter)
 return <section className="letter-content" aria-label={t('learning.demonstration')}>
  {!media&&previewImages(letter.id).length>0&&<PreviewReference key={letter.id} letter={letter} alternatives/>}
  {media&&<div className="letter-demonstrations"><h2>{t('learning.demonstration')}</h2><LetterMedia key={letter.id} letter={letter}/></div>}
  {!media&&!instructions&&!previewImages(letter.id).length&&<div className="content-pending compact-pending"><h2>{t('learning.contentPending')}</h2><p>{t('learning.lessons.briefPending')}</p></div>}
  {instructions&&letter.instructions&&<section className="instruction-content"><h2>{t('learning.howTo')}</h2><dl>{(['handPosition','fingerPosition','palmOrientation','thumbPosition','movement'] as const).map(key=>letter.instructions![key]&&<div key={key}><dt>{t(`learning.instruction.${key}`)}</dt><dd>{letter.instructions![key]![locale]}</dd></div>)}</dl>{letter.instructions.steps.length>0&&<ol>{letter.instructions.steps.map((s,i)=><li key={i}>{s[locale]}</li>)}</ol>}{letter.instructions.tips.length>0&&<><h3>{t('learning.tips')}</h3><ul>{letter.instructions.tips.map((s,i)=><li key={i}>{s[locale]}</li>)}</ul></>}</section>}
  {letter.contentStatus.commonMistakes==='approved'&&letter.review.status==='approved'&&letter.signLanguageSystemId&&!!letter.commonMistakes?.length&&<section><h2>{t('learning.mistakes')}</h2><ul>{letter.commonMistakes.map((s,i)=><li key={i}>{s[locale]}</li>)}</ul></section>}
 </section>
}
