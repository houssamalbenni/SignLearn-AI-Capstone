import { test, expect } from '@playwright/test'
import { writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import en from '../../src/locales/en/camera.json' with {type:'json'}
import type { CameraState } from '../../src/features/camera/session'
type Diagnostic=CameraState['metrics'] & {samples:CameraState['samples'];status:string;active:boolean;width:number;height:number}
test('sustained 120-second VIRTUAL camera + REAL checkpoint benchmark',async({page})=> {
  mkdirSync(path.resolve('results'),{recursive:true})
  let concurrent=0,maximum=0
  page.on('request',request=>{if(request.url().endsWith('/api/v1/predict')){concurrent++;maximum=Math.max(maximum,concurrent)}})
  const finish=(request:{url:()=>string})=>{if(request.url().endsWith('/api/v1/predict'))concurrent--}
  page.on('requestfinished',finish);page.on('requestfailed',finish)
  await page.addInitScript(()=> {
    const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices),tracks:MediaStreamTrack[]=[]
    Object.assign(window,{cameraTestTracks:tracks})
    navigator.mediaDevices.getUserMedia=async constraints=>{if(constraints?.audio!==false)throw new Error('Audio forbidden');const stream=await original(constraints);tracks.push(...stream.getTracks());return stream}
  })
  await page.goto('/recognition');await page.getByRole('button',{name:en.liveMode,exact:true}).click();await page.getByText(en.diagnostics,{exact:true}).click()
  await page.getByRole('button',{name:en.start,exact:true}).click()
  await page.getByRole('combobox',{name:en.sampling,exact:true}).selectOption('4')
  const read=async()=>JSON.parse((await page.getByTestId('camera-diagnostics').getAttribute('data-metrics'))!) as Diagnostic
  await expect.poll(async()=>(await read()).succeeded).toBeGreaterThanOrEqual(10)
  const before=await read(), started=Date.now(), memory:{seconds:number;bytes:number|null}[]=[]
  while(Date.now()-started<120000) {
    const bytes=await page.evaluate(()=> (performance as Performance & {memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize || null)
    memory.push({seconds:(Date.now()-started)/1000,bytes})
    await page.waitForTimeout(5000)
  }
  const elapsedSeconds=(Date.now()-started)/1000,after=await read()
  await page.getByRole('button',{name:en.stop,exact:true}).click()
  await expect.poll(async()=>(await read()).inFlight).toBe(false)
  await expect.poll(()=>concurrent).toBe(0)
  const stopped=await read()
  const tracksEnded=await page.evaluate(()=>(window as unknown as {cameraTestTracks:MediaStreamTrack[]}).cameraTestTracks.every(track=>track.readyState==='ended'))
  const videoDetached=await page.locator('video').evaluate(video=>(video as HTMLVideoElement).srcObject===null)
  const heapAfterStop=await page.evaluate(()=>(performance as Performance & {memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize || null)
  const samples=after.samples.filter(sample=>sample.at>(before.samples.at(-1)?.at || 0))
  const percentile=(values:number[],ratio:number)=>{const sorted=[...values].sort((a,b)=>a-b);const position=(sorted.length-1)*ratio,low=Math.floor(position),high=Math.ceil(position);return sorted[low]!+(sorted[high]!-sorted[low]!)*(position-low)}
  const stats=(key:'requestMs'|'endToEndMs'|'modelMs')=>({medianMs:percentile(samples.map(s=>s[key]),.5),p95Ms:percentile(samples.map(s=>s[key]),.95)})
  const report={runUtc:new Date().toISOString(),virtualCamera:true,physicalCamera:false,elapsedSeconds,
    captured:after.captured-before.captured,successful:after.succeeded-before.succeeded,failed:after.failed-before.failed,
    presentedFrames:after.previewFrames-before.previewFrames,skipped:after.skipped-before.skipped,cancelledDuringStop:stopped.cancelled-after.cancelled,
    cameraResolution:[after.width,after.height],inputResolution:[after.inputWidth,after.inputHeight],samplingCap:4,heapAfterStop,
    overload:after.overload-before.overload,inferenceFps:(after.succeeded-before.succeeded)/elapsedSeconds,
    previewFps:after.previewFps,maxConcurrent:maximum,latency:{request:stats('requestMs'),captureToResult:stats('endToEndMs'),model:stats('modelMs')},memory,
    sampleCount:samples.length,rawSamples:samples,cleanup:{tracksEnded,videoDetached,active:stopped.active,inFlight:stopped.inFlight,status:stopped.status,pendingHttp:concurrent}}
  writeFileSync(path.resolve(process.env.CAMERA_BENCHMARK_OUTPUT||'results/camera-benchmark.json'),JSON.stringify(report,null,2))
  expect(elapsedSeconds).toBeGreaterThanOrEqual(120);expect(report.successful).toBeGreaterThan(0);expect(after.status).toBe('active');expect(report.failed).toBe(0);expect(report.overload).toBe(0);expect(maximum).toBe(1);expect(tracksEnded).toBe(true);expect(videoDetached).toBe(true);expect(stopped.active).toBe(false)
})
