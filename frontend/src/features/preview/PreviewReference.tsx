import {useTranslation} from 'react-i18next'
import type {Letter,Media} from '../../data/educational'
import {ImageReference} from '../learning/components/LetterMedia'
import {previewEnabled,previewImages} from './data'
import type {PreviewAsset} from './data'
import './preview.css'

export function PreviewBanner(){return null}
export function PreviewConvention({alphabet}:{alphabet:string;fallback:string}){const {i18n}=useTranslation();return <>{alphabet==='english'?'English ASL':i18n.language==='ar'?'الإشارات العربية':'Arabic signs'}</>}
export function PreviewPracticeNote(props:{fallback:string}){void props;return null}

function asMedia(asset:PreviewAsset,letter:Letter):Media{
 const pending=asset.license==='Creator/license unverified'
 return {
  src:asset.src,
  alt:{en:`${letter.name.en}: hand sign`,ar:`${letter.name.ar}: إشارة يد`},
  sourceUrl:asset.sourceUrl,
  attribution:{en:`${asset.author} · ${asset.license} · ${asset.convention}`,ar:`${asset.author} · ${asset.license} · ${asset.convention}`},
  licenseStatus:pending?'pending':asset.license==='Public domain'?'public-domain':asset.license==='CC BY 4.0'?'cc-by-4.0':asset.license==='CC BY-SA 4.0'?'cc-by-sa-4.0':'cc-by-sa-3.0',
  review:{status:'candidate',reviewer:null,date:null},transcript:null,
 }
}

export function PreviewReference({letter,compact=false,alternatives=false}:{letter:Letter;compact?:boolean;alternatives?:boolean}){
 const {i18n}=useTranslation(),ar=i18n.language==='ar',images=previewImages(letter.id),primary=images[0]
 if(!primary)return null
 return <section className={`preview-reference ${compact?'compact':''}`} data-preview-letter={letter.id}>
  <ImageReference media={asMedia(primary,letter)} compact enlarge={!compact}/>
  {!compact&&<details className="asset-credit"><summary>{ar?'??????? ????????':'Sources & credits'}</summary><p>{primary.author} ? {primary.license} ? {primary.convention}</p>{primary.sourceUrl.startsWith('https://')&&<a href={primary.sourceUrl} target="_blank" rel="noreferrer">{ar?'?????? ??????':'Original source'}</a>}</details>}
  {alternatives&&images.length>1&&<details className="preview-alternatives">
   <summary>{ar?'مراجع بديلة':'Alternative references'} ({images.length-1})</summary>
   <div>{images.slice(1).map(asset=><div key={asset.id}><ImageReference media={asMedia(asset,letter)} enlarge/></div>)}</div>
  </details>}
 </section>
}

export function PreviewQuizImages({letters}:{letters:Letter[]}){
 const {i18n}=useTranslation(),ar=i18n.language==='ar'
 if(!previewEnabled)return null
 return <details className="preview-quiz panel">
  <summary>{ar?'معاينة صور تمارين الإشارات — غير مقيّمة':'Visual quiz image previews — unscored'}</summary>
  <p>{ar?'مرشّحات للمراجعة فقط؛ لا تفعّل أسئلة تعليمية معتمدة ولا تسجّل درجات.':'Review candidates only; these do not enable approved sign questions or record scores.'}</p>
  <div className="preview-quiz-grid">{letters.filter(letter=>previewImages(letter.id).length).map(letter=><article key={letter.id}><h3><bdi>{letter.character}</bdi> · {letter.name[ar?'ar':'en']}</h3><PreviewReference letter={letter} compact/></article>)}</div>
 </details>
}
