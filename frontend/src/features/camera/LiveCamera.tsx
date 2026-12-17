import {memo} from 'react'
import {geometryMessages} from '../hand-geometry/messages'
import {CameraFrameOverlay} from './CameraFrameOverlay'
import {HandSkeleton,useHandGeometry} from '../hand-geometry/useHandGeometry'
import {MotionCapture} from '../hand-geometry/motion'
import type {GeometryState} from '../hand-geometry/geometry'
import {recognitionLabel} from '../recognition/arabicMapping'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Camera, CameraOff, Pause, Play, RotateCcw, SwitchCamera, ShieldCheck, CircleDot } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ModelSelector,useModelPreference } from '../recognition/ModelSelector'
import { CameraSession } from './session'
import type { CameraState } from './session'
import { cameraConfig } from './config'
import { cameraBox } from './capture'
import { PageHeading, ErrorMessage, Notice } from '../../components/ui/Common'
import { useReady } from '../system-status/queries'
import type {RecognitionAlphabet} from '../recognition/AlphabetSelector'

export const LiveCamera=memo(function LiveCamera({embedded=false,onState,onGeometry,motion,alphabet='arabic'}:{embedded?:boolean;onState?:(state:CameraState)=>void;onGeometry?:(state:GeometryState)=>void;motion?:'j'|'z';alphabet?:RecognitionAlphabet}) {
  const { t, i18n }=useTranslation(),g=geometryMessages[i18n.language==='ar'?'ar':'en']
  const stage=useRef<HTMLDivElement>(null),video=useRef<HTMLVideoElement>(null),session=useRef<CameraSession | null>(null)
  const [snapshot,setView]=useState<CameraState | null>(null)
  const [diagnostics,setDiagnostics]=useState(false)
  const observer=useRef(onState)
  useEffect(()=>{observer.current=onState},[onState])
  const preference=useModelPreference('webcam',alphabet)
  // Never render an observation from the previous taxonomy while React commits a switch.
  const view=snapshot?.raw&&snapshot.raw.modelId!==preference.model?{...snapshot,raw:null,stable:null,matchingObservations:0,reason:'waiting' as const}:snapshot
  const ready=useReady(preference.model)
  const geometry=useHandGeometry(video,view?.status==='active'),[showSkeleton,setShowSkeleton]=useState(true)
  const geometryObserver=useRef(onGeometry);useEffect(()=>{geometryObserver.current=onGeometry},[onGeometry]);useEffect(()=>{geometryObserver.current?.(geometry)},[geometry])
  const capture=useRef<MotionCapture|null>(null),[trail,setTrail]=useState<ReturnType<MotionCapture['snapshot']>|null>(null)
  useEffect(()=>{capture.current=motion?new MotionCapture(motion):null;setTrail(null)},[motion])
  useEffect(()=>{if(capture.current)setTrail(capture.current.update(geometry,performance.now()))},[geometry])
  useEffect(()=> {
    const control=new CameraSession(video.current!)
    session.current=control
    const publish=()=>{const snapshot=control.snapshot();setView(snapshot);observer.current?.(snapshot)}
    const unsubscribe=control.subscribe(publish)
    publish()
    return ()=>{unsubscribe();control.dispose();session.current=null}
  },[])
  useLayoutEffect(()=>{if(preference.loaded)session.current?.selectModel(preference.model)},[preference.model,preference.loaded])
  const format=(value: number | null | undefined)=>value===null || value===undefined ? '—' : new Intl.NumberFormat(i18n.language,{maximumFractionDigits:1}).format(value)
  const active=view?.active || false, running=view?.status==='active'
  const connectionError=view?.error && (view.error.status>=500 || ['backend_unavailable','timeout'].includes(view.error.code))
  const predictionConfirmsConnection=active&&!!view?.metrics.succeeded&&!view.error
  const connected=!connectionError && (predictionConfirmsConnection || ready.isSuccess && !ready.isError)
  const metrics=view?.metrics
  return <div className={embedded?'camera-page practice-camera':'shell page camera-page'} data-recognition-alphabet={alphabet} data-active-model={preference.model}>{!embedded&&<PageHeading eyebrow={t('camera.eyebrow')} title={t('camera.title')} description={t('camera.description')}/>}
    <Notice>{t('camera.privacy')}</Notice>
    <div className="camera-status-row"><span className={`pill ${active?'positive':'muted'}`}><CircleDot size={14}/>{t(active?'camera.cameraActive':'camera.cameraStopped')}</span><span role="status">{t(`camera.${view?.status || 'stopped'}`,{defaultValue:t('camera.cameraStopped')})}</span><span className="camera-connection">{t('camera.connection')}: {t(connected?'camera.ready':'camera.unavailable')}</span></div>
    <div className="camera-workspace"><section className="panel camera-preview-panel" aria-label={t('camera.preview')}>
      <div ref={stage} className="camera-stage" data-testid="camera-stage" style={{aspectRatio:view?.width&&view.height?`${view.width}/${view.height}`:'4/3'}}>
        <video ref={video} muted playsInline aria-label={t('camera.preview')} style={{transform:view?.mirror===false?'none':'scaleX(-1)'}}/>
        {!active && <div className="camera-placeholder"><CameraOff size={39}/><p>{t(view?.status==='starting'?'camera.starting':'camera.consent')}</p></div>}
        <CameraFrameOverlay stage={stage} video={video}><HandSkeleton geometry={geometry} mirror={view?.mirror!==false} visible={showSkeleton} trajectory={trail?.points??[]}/><div className="box-layer" role="group" aria-label={t('lab.detectionsLegend')}>{view?.raw?.detections.map((d,i)=> {
          const b=cameraBox(d.boundingBox,view.raw!.image.width,view.raw!.image.height,view.mirror)
          return <div key={i} className={`detection-box color-${i%3}`} data-testid="camera-box" style={{left:`${b.left}%`,top:`${b.top}%`,width:`${b.width}%`,height:`${b.height}%`}}><span className="box-label" dir="ltr">{i+1}. {recognitionLabel(preference.model,d.classId,d.className)} · {(d.confidence*100).toFixed(1)}%</span></div>
        })}</div></CameraFrameOverlay>
      </div>
      <div className="camera-controls"><label className="skeleton-toggle"><input type="checkbox" checked={showSkeleton} onChange={e=>setShowSkeleton(e.target.checked)}/>{g.show}</label>
        {!active && view?.status!=='starting' ? <button className="button primary" disabled={!view || !preference.loaded} onClick={()=>{void ready.refetch();void session.current?.start()}}><Camera size={18}/>{t('camera.start')}</button> : <><button className="button secondary" onClick={()=>session.current?.stop()}><CameraOff size={18}/>{t('camera.stop')}</button>{active&&<button className="button primary" onClick={()=>{if(running)session.current?.pause();else{void ready.refetch();session.current?.resume()}}}>{running?<Pause size={18}/>:<Play size={18}/>} {t(running?'camera.pause':'camera.resume')}</button>}</>}
        <button className="button secondary" disabled={!active} onClick={()=>session.current?.reset()}><RotateCcw size={18}/>{t('camera.reset')}</button>
      </div>
      <div className="hand-geometry-status" role="status" data-testid="hand-geometry-status" data-status={geometry.status} data-hand-count={geometry.hands.length} data-reliable={geometry.hands.length===1&&geometry.hands[0]?.reliable?'true':'false'}>{g.geometry}: {g[geometry.status]} | {geometry.hands.length} {g.hands}{geometry.error&&<span> | {geometry.error}</span>}</div>
      {motion&&<section className="motion-capture" data-testid="motion-capture" data-status={trail?.status??'waiting'} data-segment-phase={trail?.segmentPhase??'armed'} data-frames={trail?.points.length??0} data-path-length={trail?.pathLength??0}><h3>{motion.toUpperCase()} | {g.motion}</h3><p>{g.segment}: {g[trail?.segmentPhase??'armed']}</p><p>{trail?.reason}</p><p>{trail?.points.length??0} frames | {((trail?.durationMs??0)/1000).toFixed(1)} s | {(trail?.pathLength??0).toFixed(2)} hand lengths</p><strong>{g.unavailable}</strong><button className="button secondary" onClick={()=>{capture.current?.reset();setTrail(null)}}>{g.retry}</button></section>}
      <details className="hand-measurements"><summary>{g.measurements}</summary>{geometry.hands.map((h,i)=><div key={i}><p>{h.handedness} | handedness {(h.handednessScore*100).toFixed(1)}% (not landmark confidence) | roll {(h.orientation.roll*180/Math.PI).toFixed(1 )} deg</p>{Object.entries(h.extension).map(([f,e])=><p key={f}>{f}: extension {e.toFixed(2)} | joint angles {h.angles[f as keyof typeof h.angles].map(a=>a.toFixed(0)+' deg').join(' / ')}</p>)}<p>Tip distances / palm length: {Object.entries(h.distances).map(([k,v])=>k+': '+v.toFixed(2)).join(' | ')}</p><p>Palm normal: {Object.values(h.orientation.normal).map(n=>n.toFixed(2)).join(', ')}</p></div>)}</details><details className="camera-settings-disclosure"><summary>{t('camera.settings')}</summary><div className="camera-settings"><ModelSelector purpose="webcam" value={preference.model} onChange={preference.select}/><label>{t('modelSelection.resolution')}<select aria-label={t('modelSelection.resolution')} value={session.current?.resolution()||416} onChange={e=>session.current?.selectResolution(Number(e.target.value))}>{alphabet==='english'?<option value="320">320</option>:<><option value="416">416</option><option value="640">640</option></>}</select></label><label>{t('camera.select')}<select value={view?.selected || ''} disabled={!view || view.status==='starting'} onChange={e=>{void session.current?.select(e.target.value)}}><option value="">{t('camera.defaultCamera')}</option>{view?.devices.map((device,i)=><option key={device.deviceId} value={device.deviceId}>{device.label || t('camera.unnamed',{number:i+1})}</option>)}</select></label><button className="button secondary" disabled={!active} onClick={()=>{void session.current?.switchFacing()}}><SwitchCamera size={18}/>{t('camera.switch')}</button><label className="mirror-toggle"><input type="checkbox" checked={view?.mirror ?? true} onChange={()=>session.current?.mirror()}/>{t('camera.mirror')}</label></div>
      <p className="camera-input-note"><ShieldCheck size={17}/>{t('camera.input')}</p></details>
      {view?.error && <ErrorMessage error={view.error}/>}
      {view?.status==='hidden' && <Notice>{t('camera.hiddenNote')}</Notice>}
    </section><aside className="panel camera-observations"><h2>{t('camera.stable')}</h2><div className="stability-progress"><progress aria-label={t('camera.matching')} max={cameraConfig.holdFrames} value={view?.matchingObservations||0}/><span>{view?.matchingObservations||0} / {cameraConfig.holdFrames} {t('camera.matching')}</span></div><div className="stable-observation" aria-live="polite"><p className="stable-name"><bdi dir="ltr">{view?.stable?.className || '—'}</bdi></p><p>{t(`camera.${view?.reason || 'waiting'}`)}</p>{view?.stable&&<small>{format(view.stable.confidence*100)}%</small>}</div><p className="helper-text">{t('camera.stableNote')}</p><p className="current-label"><bdi>{view?.raw?.detections.length===1?view.raw.detections[0]!.className:'—'}</bdi> {view?.raw?.detections.length===1?format(view.raw.detections[0]!.confidence*100)+'%':''}</p><details><summary>{t('camera.raw')}</summary><ul className="camera-raw">{view?.raw?.detections.length?view.raw.detections.map((d,i)=><li key={i}><bdi dir="ltr">{recognitionLabel(preference.model,d.classId,d.className)}</bdi><span>{format(d.confidence*100)}%</span></li>):<li>{t('camera.rawEmpty')}</li>}</ul></details><Notice>{t('lab.experimentalNote')}</Notice><p className="helper-text">{t('camera.holdHint')}</p>{view?.status!=='active'&&view?.active&&<p className="helper-text">{t('camera.recover')}</p>}</aside></div>
    <details className="panel camera-diagnostics" onToggle={event=>setDiagnostics(event.currentTarget.open)}><summary>{t('camera.diagnostics')}</summary>{diagnostics && view && metrics && <div data-testid="camera-diagnostics" data-metrics={JSON.stringify({...metrics,samplingCap:session.current?.profile(),modelId:session.current?.selectedModel(),modelImageSize:session.current?.resolution(),failureEvidence:session.current?.evidence(),samples:view.samples,status:view.status,active:view.active,width:view.width,height:view.height,raw:view.raw,stable:view.stable,mirror:view.mirror})}>
      <p><bdi>{preference.model}</bdi></p>{view.raw&&<><p><bdi>{view.raw.modelId}</bdi><code className="model-version">{view.raw.modelVersion}</code> · {format(view.raw.timingMs.total)} ms</p><ul>{view.raw.detections.map((d,i)=><li key={i}><bdi dir="ltr">{d.classId} · {recognitionLabel(preference.model,d.classId,d.className)} · xyxy [{d.boundingBox.map(v=>v.toFixed(1)).join(', ')}]</bdi></li>)}</ul></>}<label className="sampling-control">{t('camera.sampling')}<select aria-label={t('camera.sampling')} value={session.current?.profile()??cameraConfig.maxFps} onChange={event=>session.current?.setSampling(Number(event.target.value))}>{[4,6,8,10,12,15,0].map(rate=><option value={rate} key={rate}>{rate?`${rate} Hz`:t('camera.adaptive')}</option>)}</select></label>
      <p className="helper-text">{t('camera.provisional',{confidence:cameraConfig.minConfidence,frames:cameraConfig.holdFrames})}</p><dl>{[
        ['resolution',`${view.width} × ${view.height}`],['inputResolution',`${metrics.inputWidth} × ${metrics.inputHeight}`],
        ['previewFps',format(metrics.previewFps)],['inferenceFps',format(metrics.inferenceFps)],['captured',metrics.captured],['success',metrics.succeeded],['failed',metrics.failed],['overload',metrics.overload],['cancelled',metrics.cancelled],['notSampled',Math.max(0,metrics.previewFrames-metrics.captured)],['skipped',metrics.skipped],['requestMs',format(metrics.requestMs)],['endToEndMs',format(metrics.endToEndMs)],['modelMs',format(metrics.modelMs)],['inFlight',t(metrics.inFlight?'camera.yes':'camera.no')],
      ].map(([key,value])=><div key={key}><dt>{t(`camera.${key}`)}</dt><dd><bdi>{value}</bdi></dd></div>)}</dl>
    </div>}</details><div className="bottom-notice"><Notice>{t('camera.alignment')}</Notice></div>
  </div>
})
