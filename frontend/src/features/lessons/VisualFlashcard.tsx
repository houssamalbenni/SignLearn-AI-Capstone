import {useState} from 'react'
import {useTranslation} from 'react-i18next'
import type {Letter} from '../../data/educational'
import {FlashcardSign,signReady} from '../learning/components/SignVisual'
import {previewImages} from '../preview/data'
import {PreviewReference} from '../preview/PreviewReference'
function CandidateFlashcard({letter}:{letter:Letter}){
 const {i18n}=useTranslation(),ar=i18n.language==='ar',[reverse,setReverse]=useState(false),[revealed,setRevealed]=useState(false)
 return <section className="visual-flashcard preview-flashcard"><p className="preview-badge">{ar?'بطاقة معاينة غير معتمدة':'Unapproved preview flashcard'}</p>{letter.movement==='motion'?<PreviewReference letter={letter}/>:<><label>{ar?'اتجاه البطاقة':'Card direction'}<select value={reverse?'sign-written':'written-sign'} onChange={e=>{setReverse(e.target.value==='sign-written');setRevealed(false)}}><option value="written-sign">{ar?'الحرف ثم الصورة المرشحة':'Written letter → candidate image'}</option><option value="sign-written">{ar?'الصورة المرشحة ثم الحرف':'Candidate image → written letter'}</option></select></label>{(reverse||revealed)&&<PreviewReference letter={letter}/>}<p className="visual-letter">{!reverse||revealed?`${letter.character} · ${letter.name[ar?'ar':'en']}`:'?'}</p><button className="button secondary" aria-expanded={revealed} onClick={()=>setRevealed(v=>!v)}>{ar?(revealed?'إخفاء':'إظهار'):(revealed?'Hide':'Reveal')}</button></>}</section>
}
export function VisualFlashcard({letter}:{letter:Letter}){
 const {t,i18n}=useTranslation(),[mode,setMode]=useState('written-sign'),[revealed,setRevealed]=useState(false)
 if(!signReady(letter)&&previewImages(letter.id).length)return <CandidateFlashcard letter={letter}/>
 return <section className="visual-flashcard"><label>{t('visual.flashcardMode')}<select value={mode} onChange={e=>{setMode(e.target.value);setRevealed(false)}} disabled={!signReady(letter)}><option value="written-sign">{t('visual.writtenSign')}</option><option value="sign-written">{t('visual.signWritten')}</option></select></label>{!signReady(letter)?<p>{t('visual.unavailable')}</p>:<>{(mode==='sign-written'||revealed)&&<FlashcardSign letter={letter}/>}<p className="visual-letter">{mode==='written-sign'||revealed?`${letter.character} · ${letter.name[i18n.language==='ar'?'ar':'en']}`:'?'}</p><button className="button secondary" aria-expanded={revealed} onClick={()=>setRevealed(v=>!v)}>{t(revealed?'learning.lessons.hide':'visual.reveal')}</button></>}</section>
}
