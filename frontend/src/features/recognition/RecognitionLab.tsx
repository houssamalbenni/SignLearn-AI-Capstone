import {recognitionLabel} from './arabicMapping'
import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FileImage, ImagePlus, ScanLine, ShieldCheck, UploadCloud, X, LoaderCircle, CircleDashed, Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useModels, useReady } from '../system-status/queries'
import { PageHeading, ErrorMessage, Notice } from '../../components/ui/Common'
import { useRecognition } from './useRecognition'
import { ImagePreview } from './ImagePreview'
import { ModelSelector,useModelPreference } from './ModelSelector'
import { predictImage } from '../../services/api'
import { prepareImage } from './image'
import { LiveCamera } from '../camera/LiveCamera'
import {AlphabetSelector} from './AlphabetSelector'
import type {RecognitionAlphabet} from './AlphabetSelector'
export function RecognitionLab() {
  const { t }=useTranslation()
  const [params,setParams]=useSearchParams()
  const mode=params.get('mode')==='camera'?'camera':'upload'
  const alphabet:RecognitionAlphabet=params.get('alphabet')==='english'?'english':'arabic'
  const setMode=(mode:string)=>setParams({mode,alphabet})
  return <><div className="shell recognition-modes" role="group" aria-label={t('camera.modeChooser')}><AlphabetSelector value={alphabet} onChange={alphabet=>setParams({mode,alphabet})}/><button className={`button ${mode==='upload'?'primary':'secondary'}`} aria-pressed={mode==='upload'} onClick={()=>setMode('upload')}>{t('camera.uploadMode')}</button><button className={`button ${mode==='camera'?'primary':'secondary'}`} aria-pressed={mode==='camera'} onClick={()=>setMode('camera')}>{t('camera.liveMode')}</button></div>{alphabet==='english'&&<div className="shell"><p className="helper-text" role="note">{t('recognitionAlphabet.experimental')}</p></div>}{mode==='upload'?<ImageRecognitionLab key={alphabet} alphabet={alphabet}/>:<LiveCamera alphabet={alphabet}/>}</>
}
export function ImageRecognitionLab({alphabet='arabic',embedded=false}:{alphabet?:RecognitionAlphabet;embedded?:boolean}) {
  const { t, i18n } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const preference=useModelPreference('upload',alphabet)
  const recognition = useRecognition(predictImage,prepareImage,preference.model)
  const models = useModels()
  const ready = useReady(preference.model)
  const model = models.data?.models.find(model => model.id === preference.model)
  const available = preference.loaded && ready.isSuccess && !ready.isError && !models.isError && model?.ready === true
  const number = (value: number, digits = 1) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: digits }).format(value)
  const choose = (files: FileList | null) => { const file = files?.[0]; if (file) void recognition.select(file) }
  return <div className={embedded?'practice-upload lab-page':'shell page lab-page'}>{!embedded&&<PageHeading eyebrow={t('lab.eyebrow')} title={t('lab.title')} description={t('lab.description')}/>}
    <details className="panel model-settings"><summary>{t('modelSelection.uploadSettings')}</summary><ModelSelector purpose="upload" value={preference.model} onChange={preference.select}/></details>
    <div className="lab-context"><span className="model-chip"><ScanLine size={17}/>{t(alphabet==='english'?'recognitionAlphabet.english':'lab.modelLanguage')}</span><span className={`pill ${available ? 'positive' : 'muted'}`}>{available ? t('common.readiness') : t('common.unavailable')}</span><span className="lab-context-note">{t('experimental')}</span></div>
    <div className="lab-workspace"><section className="panel upload-panel" aria-label={t('lab.upload')}><div className="panel-heading"><h2><FileImage size={19}/>{t('lab.upload')}</h2>{recognition.image && <button className="icon-button" aria-label={t('lab.reset')} onClick={() => { recognition.reset(); if (input.current) input.current.value = '' }}><X size={19}/></button>}</div>
      <input ref={input} className="sr-only" tabIndex={-1} type="file" id="image-upload" accept="image/jpeg,image/png" aria-label={t('lab.fileLabel')} onChange={event => { choose(event.target.files); event.target.value = '' }}/>
      <div className={`upload-area ${dragging ? 'dragging' : ''} ${recognition.image ? 'has-image' : ''}`} onDragOver={event => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); choose(event.dataTransfer.files) }}>
        {recognition.image ? <ImagePreview image={recognition.image} result={recognition.result}/> : <div className="upload-placeholder"><span className="upload-icon"><UploadCloud size={31}/></span><h3>{recognition.preparing ? t('lab.preparing') : t('lab.drop')}</h3><p>{t('lab.or')}</p><button className="button secondary" onClick={() => input.current?.click()} disabled={recognition.preparing}><ImagePlus size={18}/>{t('lab.browse')}</button><small>{t('lab.limits')}</small></div>}
      </div>
      {recognition.image && <div className="file-detail"><FileImage size={18}/><bdi title={recognition.image.file.name}>{recognition.image.file.name}</bdi><span dir="ltr">{recognition.image.width} × {recognition.image.height}</span></div>}
      <div className="upload-actions"><button className="button primary analyze-button" disabled={!recognition.image || recognition.preparing || recognition.pending || !available || recognition.retrySeconds > 0} onClick={() => { void recognition.submit() }}>{recognition.pending ? <LoaderCircle size={19} className="spin"/> : <ScanLine size={19}/>} {recognition.pending ? t('lab.analyzing') : recognition.retrySeconds > 0 ? t('lab.retry', { seconds: recognition.retrySeconds }) : recognition.result ? t('lab.tryAgain') : t('lab.analyze')}</button>{recognition.pending && <button className="button secondary" onClick={recognition.cancel}>{t('lab.cancel')}</button>}</div>
      {!available && <p className="helper-text">{t('lab.waiting')}</p>}
      {ready.isError && !available && <ErrorMessage error={ready.error} retry={() => { void ready.refetch(); void models.refetch() }}/ >}
      {models.isError && !ready.isError && <ErrorMessage error={models.error} retry={() => { void models.refetch() }}/>}
      {recognition.error && <ErrorMessage error={recognition.error}/>}
      <div className="privacy-note"><ShieldCheck size={18}/><p>{t('lab.privacy')}</p></div>
    </section>
    <section className="panel results-panel" aria-label={t('lab.observations')}><div className="panel-heading"><h2><ScanLine size={19}/>{t('lab.observations')}</h2></div><div aria-live="polite" aria-busy={recognition.pending}>
      {recognition.pending ? <div className="results-empty"><span className="empty-icon"><LoaderCircle className="spin" size={32}/></span><h3>{t('lab.analyzing')}</h3></div> : recognition.result ? <div className="result-content">
        <div className="result-summary"><span className="pill positive">{t('lab.resultCount', { count: recognition.result.detections.length })}</span></div>
        {recognition.result.detections.length === 0 ? <div className="no-detection"><CircleDashed size={32}/><h3>{t('lab.noDetection')}</h3><p>{t('lab.noDetectionText')}</p></div> : <ol className="detection-list">{recognition.result.detections.map((d,i) => <li key={i} className={`detection-card color-${i%3}`}><div className="detection-title"><span className="detection-index">{i+1}</span><bdi className="class-name" dir="ltr">{recognitionLabel(preference.model,d.classId,d.className)}</bdi><span className="confidence">{number(d.confidence*100)}%</span></div><div className="confidence-track"><div style={{ width: `${d.confidence*100}%` }}/></div><details><summary>{t('technical')}</summary><div className="detection-meta"><span>{t('lab.originalId')}: <bdi>{d.classId}</bdi></span><span>{t('lab.confidence')}</span></div><small className="coordinates" dir="ltr">xyxy [{d.boundingBox.map(v => v.toFixed(1)).join(', ')}]</small></details></li>)}</ol>}
        <details><summary>{t('technical')}</summary><dl className="result-metadata"><div><dt>{t('lab.model')}</dt><dd><bdi dir="ltr">{recognition.result.modelId}</bdi><code className="model-version">{recognition.result.modelVersion}</code></dd></div><div><dt>{t('lab.inference')}</dt><dd>{number(recognition.result.timingMs.inference)} {t('lab.milliseconds')}</dd></div><div><dt>{t('lab.serverTime')}</dt><dd>{number(recognition.result.timingMs.total)} {t('lab.milliseconds')}</dd></div><div><dt>{t('lab.imageSize')}</dt><dd dir="ltr">{recognition.result.image.width} × {recognition.result.image.height}</dd></div></dl></details>
        <button className="button secondary wide" onClick={() => { recognition.reset(); input.current?.click() }}><ImagePlus size={18}/>{t('lab.reset')}</button>
      </div> : <div className="results-empty"><span className="empty-icon"><ScanLine size={37}/></span><h3>{t('lab.before')}</h3><p>{t('lab.beforeText')}</p></div>}
    </div><div className="results-note"><Info size={18}/><p>{t('lab.experimentalNote')}</p></div></section></div>
    <div className="lab-bottom"><Notice>{t('home.scope')}</Notice></div>
  </div>
}
