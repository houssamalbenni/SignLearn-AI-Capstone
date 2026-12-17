import { useEffect,useId,useRef,useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Letter,Media } from '../../../data/educational'
import { approvedMedia } from '../../../data/educational'
function Attribution({media}:{media:Media}){
  const {t,i18n}=useTranslation(),locale=i18n.language==='ar'?'ar':'en'
  return <figcaption>{media.attribution[locale]} {media.sourceUrl.startsWith('https://')?<a href={media.sourceUrl} target="_blank" rel="noopener noreferrer">{t('learning.source')}</a>:<span>{t('learning.source')}</span>} <span>{t(`learning.license.${media.licenseStatus}`)}</span></figcaption>
}
export function ImageReference({media,enlarge=false,compact=false}:{media:Media;enlarge?:boolean;compact?:boolean}){
  const {t,i18n}=useTranslation(),[failed,setFailed]=useState(false),[expanded,setExpanded]=useState(false),dialog=useRef<HTMLDialogElement>(null),heading=useId()
  useEffect(()=>{
    const element=dialog.current
    if(expanded)element?.showModal()
    return()=>{if(element?.open)element.close()}
  },[expanded,failed])
  if(failed)return <p role="status">{t('learning.mediaError')}</p>
  const locale=i18n.language==='ar'?'ar':'en'
  const image=<img loading="lazy" decoding="async" className="sign-reference" width="640" height="480" src={media.src} alt={media.alt[locale]} onError={()=>setFailed(true)}/>
  return <figure className="educational-figure">{enlarge?<><button className="image-enlarge" aria-label={`${media.alt[locale]} ${t('learning.enlarge')}`} onClick={()=>setExpanded(true)}>{image}<span>{t('learning.enlarge')}</span></button>{expanded&&<dialog ref={dialog} className="educational-image-dialog" aria-labelledby={heading} onClose={()=>setExpanded(false)}><div className="dialog-heading"><h2 id={heading}>{media.alt[locale]}</h2><button className="button secondary small" onClick={()=>{dialog.current?.close();setExpanded(false)}}>{t('learning.closeImage')}</button></div><img className="sign-reference" src={media.src} alt={media.alt[locale]}/><p>{media.attribution[locale]}</p>{document.fullscreenEnabled&&<button className="button secondary" onClick={()=>{void dialog.current?.requestFullscreen().catch(()=>{/* the enlarged dialog remains usable */})}}>{t('learning.fullscreen')}</button>}</dialog>}</>:image}{!compact&&<Attribution media={media}/>}</figure>
}
export function VideoReference({media}:{media:Media}){
  const {t,i18n}=useTranslation(),ref=useRef<HTMLVideoElement>(null),[failed,setFailed]=useState(false)
  const locale=i18n.language==='ar'?'ar':'en'
  useEffect(()=>{
    const video=ref.current
    // Restore after React StrictMode's intentional setup/cleanup/setup cycle.
    if(video&&!failed)video.setAttribute('src',media.src)
    return()=>{if(video){video.pause();video.removeAttribute('src');video.load()}}
  },[media.src,failed])
  if(failed)return <p role="status">{t('learning.mediaError')}</p>
  return <figure className="educational-figure"><video ref={ref} className="sign-reference" controls playsInline preload="none" aria-label={media.alt[locale]} onError={()=>setFailed(true)} src={media.src}/><div className="media-tools"><button className="button secondary small" onClick={()=>{if(ref.current){ref.current.currentTime=0;void ref.current.play().catch(()=>setFailed(true))}}}>{t('learning.replay')}</button><label>{t('learning.speed')} <select defaultValue="1" onChange={e=>{if(ref.current)ref.current.playbackRate=Number(e.target.value)}}><option value="1">1×</option><option value="0.75">0.75×</option><option value="0.5">0.5×</option></select></label>{document.fullscreenEnabled&&<button className="button secondary small" onClick={()=>{void ref.current?.requestFullscreen().catch(()=>{/* native controls remain available */})}}>{t('learning.fullscreen')}</button>}</div><Attribution media={media}/>{media.transcript&&<details className="video-transcript"><summary>{t('learning.transcript')}</summary><p>{media.transcript[locale]}</p></details>}</figure>
}
export function LetterMedia({letter}:{letter:Letter}){
  if(!letter.signLanguageSystemId)return null
  return <>{approvedMedia(letter.image)&&letter.contentStatus.image==='approved'&&<ImageReference key={letter.image.src} media={letter.image} enlarge/>}{approvedMedia(letter.video)&&letter.contentStatus.video==='approved'&&<VideoReference key={letter.video.src} media={letter.video}/>}</>
}
