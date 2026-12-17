import {useState} from 'react'
import type {Letter} from '../../data/educational'
import {approvedMedia} from '../../data/educational'
import {previewImages} from '../preview/data'
import {useSignText} from './messages'
export function reference(letter:Letter){
 if(letter.signLanguageSystemId&&letter.contentStatus.image==='approved'&&approvedMedia(letter.image))return {src:letter.image.src,provisional:false}
 const image=previewImages(letter.id)[0];return image?{src:image.src,provisional:true}:null
}
export function suitable(letters:Letter[]){return letters.filter(l=>reference(l)!==null)}
/** Questions deliberately omit letter names, source captions and identifying filenames. */
export function SignImage({letter,anonymous=false,number=1}:{letter:Letter;anonymous?:boolean;number?:number}){
 const {s,locale}=useSignText(),[failed,setFailed]=useState(false),image=reference(letter)
 return !image||failed?<span className="sign-unavailable" role="status">{s('unavailable')}</span>:<img className="sign-drawing" src={image.src} alt={anonymous?`${s('sign')} ${number}`:`${s('reference')}: ${letter.character} · ${letter.name[locale]}`} width="512" height="512" onError={()=>setFailed(true)}/>
}
