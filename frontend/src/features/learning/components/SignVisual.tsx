import {useTranslation} from 'react-i18next'
import type {Letter} from '../../../data/educational'
import {approvedMedia,hasInstructionalContent} from '../../../data/educational'
import {ImageReference,LetterMedia} from './LetterMedia'
import {previewImages} from '../../preview/data'
import {PreviewReference} from '../../preview/PreviewReference'
/** A static reference is never a complete demonstration of a motion sign. */
export function signReady(letter:Letter){return hasInstructionalContent(letter)&&(letter.movement==='motion'?letter.contentStatus.video==='approved'&&approvedMedia(letter.video):letter.contentStatus.image==='approved'&&approvedMedia(letter.image))}
export function SignVisual({letter,compact=false}:{letter:Letter;compact?:boolean}){
 const {t}=useTranslation()
 if(letter.signLanguageSystemId&&letter.contentStatus.image==='approved'&&approvedMedia(letter.image))return <div className={`sign-visual ${compact?'compact':''}`}><ImageReference media={letter.image} compact={compact} enlarge={!compact}/>{letter.movement==='motion'&&<p className="helper-text">{t('learning.motionNotice')}</p>}</div>
 if(previewImages(letter.id).length)return <div className={`sign-visual ${compact?'compact':''}`}><PreviewReference letter={letter} compact={compact}/></div>
 return <div className={`sign-visual sign-pending ${compact?'compact':''}`} role="note"><span>{t('visual.pendingImage')}</span></div>
}
export function FlashcardSign({letter}:{letter:Letter}){return signReady(letter)?<LetterMedia letter={letter}/>:null}
