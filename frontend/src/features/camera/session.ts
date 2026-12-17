import { config } from '../../config/env'
import { predictImage } from '../../services/api'
import { ApiError } from '../../services/client'
import type { Prediction, Detection } from '../../types/api'
import { cameraConfig,defaultSampling } from './config'
import type { CameraConfig } from './config'
import { captureFrame } from './capture'
import { Stabilizer } from './stabilizer'
import type { StabilityReason } from './stabilizer'

export type CameraStatus = 'stopped' | 'starting' | 'active' | 'paused' | 'hidden' | 'error'
export interface Sample { at: number; requestMs: number; endToEndMs: number; modelMs: number }
export interface Metrics { captured: number; succeeded: number; failed: number; overload: number; cancelled: number; skipped: number; previewFrames: number; elapsedMs: number; previewFps: number | null; inferenceFps: number; requestMs: number; endToEndMs: number; modelMs: number; inFlight: boolean; inputWidth: number; inputHeight: number }
export interface CameraState { status: CameraStatus; active: boolean; mirror: boolean; devices: MediaDeviceInfo[]; selected: string; width: number; height: number; raw: Prediction | null; stable: Detection | null; matchingObservations?: number; reason: StabilityReason; error: ApiError | null; metrics: Metrics; samples: Sample[] }
interface Dependencies { media: MediaDevices | undefined; capture: typeof captureFrame; predict: typeof predictImage; now: () => number; secure: () => boolean; hidden: () => boolean }
const emptyMetrics = (): Metrics => ({captured:0,succeeded:0,failed:0,overload:0,cancelled:0,skipped:0,previewFrames:0,elapsedMs:0,previewFps:null,inferenceFps:0,requestMs:0,endToEndMs:0,modelMs:0,inFlight:false,inputWidth:0,inputHeight:0})
export function cameraError(error: unknown) {
  if(error instanceof ApiError) return error
  const name=error instanceof DOMException || error instanceof Error ? error.name : ''
  const code: Record<string,string>={NotAllowedError:'camera_denied',SecurityError:'camera_insecure',NotFoundError:'camera_missing',DevicesNotFoundError:'camera_missing',NotReadableError:'camera_busy',TrackStartError:'camera_busy',OverconstrainedError:'camera_constraint'}
  return new ApiError(code[name] || 'camera_error')
}

export class CameraSession {
  private state: CameraState = {status:'stopped',active:false,mirror:true,devices:[],selected:'',width:0,height:0,raw:null,stable:null,reason:'waiting',error:null,metrics:emptyMetrics(),samples:[]}
  private listeners=new Set<() => void>()
  private stream: MediaStream | null = null
  private epoch=0
  private disposed=false
  private timer: ReturnType<typeof setTimeout> | undefined
  private heartbeat: ReturnType<typeof setInterval> | undefined
  private callback: number | undefined
  private controller: AbortController | null = null
  private busy=false
  private modelId='arabic-yolov8n'
  private imageSize=416
  private lastMediaTime=-1
  private presentedTime=-1
  private lastSourceAdvancedAt=0
  private lastResultAt=-Infinity
  private startedAt=0
  private endedAt=0
  private failures=0
  private latencyAverage=0
  private nextAllowedAt=0
  private facing: 'user'|'environment'='user'
  private metrics=emptyMetrics()
  private samples: Sample[]=[]
  private failuresEvidence: {status:number;code:string;requestId:string|null;durationMs:number;at:number}[]=[]
  private stabilization: Stabilizer
  private cleanupTracks: (()=>void)[]=[]
  private pendingDeadline: ReturnType<typeof setTimeout> | undefined
  private settings: CameraConfig
  private dependencies: Dependencies
  private video: HTMLVideoElement
  constructor(video: HTMLVideoElement, settings: CameraConfig=cameraConfig, overrides: Partial<Dependencies>={}) {
    this.video=video; this.settings={...settings}
    this.dependencies={media:navigator.mediaDevices,capture:captureFrame,predict:predictImage,now:()=>performance.now(),secure:()=>window.isSecureContext,hidden:()=>document.hidden,...overrides}
    this.stabilization=new Stabilizer(settings)
    document.addEventListener('visibilitychange',this.visibility)
    this.dependencies.media?.addEventListener?.('devicechange',this.deviceChange)
    video.addEventListener('resize',this.resize)
  }
  subscribe=(listener: ()=>void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  snapshot=() => this.state
  private emit(patch: Partial<CameraState>={}) {
    const elapsed=this.startedAt ? Math.max(1,(this.endedAt || this.dependencies.now())-this.startedAt) : 0
    this.state={...this.state,...patch,matchingObservations:this.stabilization.matchingObservations, metrics:{...this.metrics,elapsedMs:elapsed,inFlight:this.busy,inferenceFps:elapsed ? this.metrics.succeeded*1000/elapsed : 0,
      previewFps:this.callback !== undefined && elapsed ? this.metrics.previewFrames*1000/elapsed : null},samples:this.samples.slice()}
    if(!this.disposed) this.listeners.forEach(listener=>listener())
  }
  private clearWork() { clearTimeout(this.timer); this.timer=undefined; if(this.controller) this.nextAllowedAt=Math.max(this.nextAllowedAt,this.dependencies.now()+2000);this.controller?.abort(); this.controller=null; this.stabilization.reset(); this.lastResultAt=-Infinity }
  private releaseStream() {
    this.cleanupTracks.forEach(cleanup=>cleanup()); this.cleanupTracks=[]
    this.stream?.getTracks().forEach(track=>track.stop()); this.stream=null
    if(this.callback!==undefined) this.video.cancelVideoFrameCallback?.(this.callback)
    this.callback=undefined; this.video.srcObject=null
    clearInterval(this.heartbeat); this.heartbeat=undefined
  }
  stop=() => {
    this.epoch++; clearTimeout(this.pendingDeadline); this.clearWork(); this.releaseStream()
    if(this.startedAt) this.endedAt=this.dependencies.now()
    this.emit({status:'stopped',active:false,raw:null,stable:null,reason:'waiting',error:null})
  }
  async start(selected=this.state.selected, facing?: 'user'|'environment') {
    this.stop()
    if(this.disposed) return
    if(!this.dependencies.secure()) { this.emit({status:'error',error:new ApiError('camera_insecure')}); return }
    if(!this.dependencies.media?.getUserMedia) { this.emit({status:'error',error:new ApiError('camera_unsupported')}); return }
    if(!['127.0.0.1','localhost','[::1]'].includes(new URL(config.apiBase).hostname)) { this.emit({status:'error',error:new ApiError('camera_local_only')}); return }
    const epoch=this.epoch
    this.emit({status:'starting',selected,error:null})
    // A user can ignore the permission prompt indefinitely. Late streams are still stopped.
    this.pendingDeadline=setTimeout(()=>{ if(epoch===this.epoch && this.state.status==='starting') { this.epoch++; this.emit({status:'error',error:new ApiError('camera_permission_timeout')}) } },30000)
    try {
      const stream=await this.dependencies.media.getUserMedia({audio:false,video:{width:{ideal:640},height:{ideal:480},
        ...(selected ? {deviceId:{exact:selected}} : facing ? {facingMode:{exact:facing}} : {facingMode:{ideal:this.facing}})}})
      if(epoch!==this.epoch || this.disposed) { stream.getTracks().forEach(track=>track.stop()); return }
      clearTimeout(this.pendingDeadline)
      this.stream=stream; this.video.srcObject=stream
      for(const track of stream.getTracks()) { const ended=()=>{ this.stop(); this.emit({status:'error',error:new ApiError('camera_disconnected')}) }; track.addEventListener('ended',ended); this.cleanupTracks.push(()=>track.removeEventListener('ended',ended)) }
      await this.video.play()
      if(epoch!==this.epoch || this.disposed) return
      if(!this.video.videoWidth || !this.video.videoHeight) throw new ApiError('camera_not_ready')
      this.startedAt=this.dependencies.now(); this.endedAt=0; this.metrics=emptyMetrics();this.samples=[];this.failures=0;this.latencyAverage=0;this.lastMediaTime=-1
      this.presentedTime=-1
      this.lastSourceAdvancedAt=this.dependencies.now()
      if(facing) this.facing=facing
      this.emit({status:this.dependencies.hidden() ? 'hidden':'active',active:true,width:this.video.videoWidth,height:this.video.videoHeight,mirror:facing ? facing==='user' : this.state.mirror,error:null})
      let previous: number | undefined
      const observe: VideoFrameRequestCallback=(_at,metadata)=> {
        if(this.stream!==stream || this.disposed) return
        this.presentedTime=metadata.mediaTime
        this.metrics.previewFrames+=previous===undefined ? 1 : Math.max(0,metadata.presentedFrames-previous)
        previous=metadata.presentedFrames
        this.callback=this.video.requestVideoFrameCallback(observe)
      }
      if(this.video.requestVideoFrameCallback) this.callback=this.video.requestVideoFrameCallback(observe)
      let ticks=0
      this.heartbeat=setInterval(()=> {
        ticks++
        const stale=this.state.raw && this.dependencies.now()-this.lastResultAt>=this.settings.expiryMs
        if(stale) { this.stabilization.reset('expired');this.emit({raw:null,stable:null,reason:'expired'}) }
        else if(ticks%4===0) this.emit()
      },250)
      void this.refreshDevices()
      if(epoch===this.epoch && this.state.status==='active') this.queue(0)
    } catch(error) {
      if(epoch!==this.epoch || this.disposed) return
      clearTimeout(this.pendingDeadline);this.releaseStream();this.emit({status:'error',active:false,error:cameraError(error)})
    }
  }
  private refreshDevices=async () => { if(!this.stream || this.disposed)return;try { const devices=await this.dependencies.media?.enumerateDevices(); if(!this.disposed && this.stream) this.emit({devices:devices?.filter(device=>device.kind==='videoinput') || []}) } catch { /* Device labels may be unavailable; default camera remains usable. */ } }
  private deviceChange=async () => { await this.refreshDevices();if(this.stream && this.state.devices.length===0){this.stop();this.emit({status:'error',error:new ApiError('camera_disconnected')})} }
  private visibility=() => { if(this.dependencies.hidden() && this.stream) this.pause(true) }
  private resize=() => {
    if(!this.stream || !this.state.active || !this.video.videoWidth) return
    if(this.state.width===this.video.videoWidth && this.state.height===this.video.videoHeight) return
    this.epoch++; this.clearWork();this.lastMediaTime=-1;this.presentedTime=-1
    this.emit({width:this.video.videoWidth,height:this.video.videoHeight,raw:null,stable:null,reason:'waiting'})
    if(this.state.status==='active') this.queue(0)
  }
  pause=(hidden=false) => { if(!this.stream) return; this.epoch++;this.clearWork();this.emit({status:hidden?'hidden':'paused',raw:null,stable:null,reason:'waiting'}) }
  resume=() => { if(!this.stream || this.dependencies.hidden()) return; this.epoch++; this.clearWork(); this.failures=0;this.lastMediaTime=-1;this.lastSourceAdvancedAt=this.dependencies.now();this.emit({status:'active',error:null,raw:null,stable:null,reason:'waiting'});this.queue(0) }
  reset=() => { const paused=this.state.status!=='active';if(this.state.status!=='starting')this.epoch++;this.clearWork();this.failures=0;this.lastMediaTime=-1;this.emit({raw:null,stable:null,reason:'waiting',error:null});if(!paused)this.queue(0) }
  mirror=() => this.emit({mirror:!this.state.mirror})
  selectModel=(modelId:string) => {
    if(!['arabic-yolov8n','arabic-yolo11s-main','arabic-original-yolo11s','english-asl-yolov8n'].includes(modelId))throw new Error('Invalid model')
    this.imageSize=modelId==='english-asl-yolov8n'?320:this.imageSize===320?416:this.imageSize
    this.modelId=modelId;this.settings.maxFps=defaultSampling(modelId)
    this.reset();this.metrics=emptyMetrics();this.samples=[];this.failuresEvidence=[];this.latencyAverage=0
    this.startedAt=this.dependencies.now();this.endedAt=this.state.active?0:this.startedAt
    this.emit()
  }
  selectResolution=(size:number) => {if(!(this.modelId==='english-asl-yolov8n'?[320]:[416,640]).includes(size))throw new Error('Invalid resolution');this.imageSize=size;this.reset();this.metrics=emptyMetrics();this.samples=[];this.latencyAverage=0;this.startedAt=this.dependencies.now();this.emit()}
  selectedModel=()=>this.modelId
  resolution=()=>this.imageSize
  profile=() => this.settings.maxFps
  evidence=() => this.failuresEvidence.slice()
  setSampling=(rate:number) => {if(!Number.isFinite(rate)||rate<0||rate>15)throw new Error('Invalid sampling profile');this.settings.maxFps=rate;this.reset()}
  private interval=() => this.settings.maxFps>0?1000/this.settings.maxFps:0
  select=async (id: string) => { const active=this.state.active,paused=this.state.status!=='active'; this.emit({selected:id});if(active) {await this.start(id);if(paused&&this.stream)this.pause()} }
  switchFacing=async () => { const paused=this.state.status!=='active'; const facing=this.facing==='user'?'environment':'user'; await this.start('',facing);if(paused&&this.stream)this.pause() }
  private valid(epoch: number) { return !this.disposed && this.state.status==='active' && !!this.stream && !this.dependencies.hidden() && epoch===this.epoch }
  private queue(delay: number) { clearTimeout(this.timer);if(this.valid(this.epoch)) { const epoch=this.epoch;this.timer=setTimeout(()=>{void this.step(epoch)},Math.max(delay,this.nextAllowedAt-this.dependencies.now())) } }
  private async step(epoch: number) {
    if(!this.valid(epoch)) return
    if(this.busy) { this.queue(100); return }
    const sourceTime=this.callback!==undefined ? this.presentedTime : this.video.currentTime
    if(this.video.readyState<2 || sourceTime<0 || sourceTime===this.lastMediaTime) { this.metrics.skipped++;if(this.dependencies.now()-this.lastSourceAdvancedAt>=5000){this.pause();this.emit({error:new ApiError('camera_not_ready')})}else this.queue(Math.max(16,this.interval()));return }
    this.lastMediaTime=sourceTime
    this.lastSourceAdvancedAt=this.dependencies.now()
    this.busy=true; this.emit()
    const began=this.dependencies.now()
    const metrics=this.metrics
    let sent=false
    let delay=this.interval()
    try {
      const frame=await this.dependencies.capture(this.video,this.settings.maxSide,this.settings.quality)
      metrics.captured++
      if(!this.valid(epoch)) return
      metrics.inputWidth=frame.width;metrics.inputHeight=frame.height
      const controller=new AbortController();this.controller=controller
      const requested=this.dependencies.now()
      sent=true
      const raw=await this.dependencies.predict(frame.file,metrics.captured,controller.signal,this.modelId,this.imageSize,'webcam')
      const received=this.dependencies.now()
      if(epoch!==this.epoch || this.disposed) { metrics.skipped++;return }
      if(raw.image.width!==frame.width || raw.image.height!==frame.height) throw new ApiError('image_mismatch')
      metrics.succeeded++;this.failures=0
      metrics.requestMs=received-requested;metrics.endToEndMs=received-frame.capturedAt;metrics.modelMs=raw.timingMs.inference
      this.latencyAverage=this.latencyAverage ? .8*this.latencyAverage+.2*metrics.requestMs : metrics.requestMs
      this.samples.push({at:received,requestMs:metrics.requestMs,endToEndMs:metrics.endToEndMs,modelMs:metrics.modelMs});if(this.samples.length>1024)this.samples.shift()
      if(metrics.endToEndMs>this.settings.expiryMs) {this.stabilization.reset('expired');this.emit({raw:null,stable:null,reason:'expired',error:null})}
      else {this.stabilization.update(raw,received);this.lastResultAt=received;this.emit({raw,stable:this.stabilization.stable,reason:this.stabilization.reason,error:null})}
      delay=Math.max(0,this.interval()-(received-began),this.latencyAverage*.25)
    } catch(error) {
      const problem=cameraError(error)
      if(epoch!==this.epoch || this.disposed || problem.code==='cancelled') {metrics.cancelled++;return}
      if(sent)metrics.failed++;else metrics.skipped++
      if(sent){this.failuresEvidence.push({status:problem.status,code:problem.code,requestId:problem.requestId,durationMs:problem.durationMs,at:this.dependencies.now()});if(this.failuresEvidence.length>100)this.failuresEvidence.shift()}
      if(problem.status===429)metrics.overload++
      this.failures++;this.stabilization.reset()
      delay=Math.max(problem.retryAfterMs,Math.min(this.settings.maxBackoffMs,500*2**(this.failures-1)))
      // A timeout/cancel can leave CPU work alive: allow at least the server's default 2s deadline.
      if(problem.code==='timeout' || problem.status===504) delay=Math.max(delay,2000)
      this.nextAllowedAt=Math.max(this.nextAllowedAt,this.dependencies.now()+delay)
      const fatal=[400,409,413,415,422].includes(problem.status) || ['image_mismatch','invalid_response','model_mismatch'].includes(problem.code)
      if(fatal || this.failures>=this.settings.failureLimit) this.pause()
      this.emit({raw:null,stable:null,reason:'waiting',error:problem})
    } finally {
      this.busy=false;this.controller=null;this.emit()
      if(this.valid(this.epoch)) this.queue(delay)
    }
  }
  dispose=() => { this.stop();this.disposed=true;this.listeners.clear();document.removeEventListener('visibilitychange',this.visibility);this.dependencies.media?.removeEventListener?.('devicechange',this.deviceChange);this.video.removeEventListener('resize',this.resize) }
}
