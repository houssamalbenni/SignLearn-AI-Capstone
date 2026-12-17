import {test,expect} from '@playwright/test'
import type {Request} from '@playwright/test'
import {mkdirSync,writeFileSync} from 'node:fs'
import path from 'node:path'
mkdirSync(path.resolve(process.env.PRACTICE_VALIDATION_DIR??'../.runtime/test-evidence/practice'),{recursive:true})
import camera from '../../src/locales/en/camera.json' with {type:'json'}
import practice from '../../src/locales/en/practice.json' with {type:'json'}
type Sample={at:number;requestMs:number;endToEndMs:number;modelMs:number}
type Metrics={succeeded:number;failed:number;overload:number;inFlight:boolean;active:boolean;modelId:string;samplingCap:number;raw:{modelId:string;modelVersion:string}|null;samples:Sample[];previewFps:number;matchingObservations?:number}
async function diagnostics(page:import('@playwright/test').Page){return JSON.parse((await page.getByTestId('camera-diagnostics').getAttribute('data-metrics'))!) as Metrics}
async function setup(page:import('@playwright/test').Page){
 await page.addInitScript(()=>{
  const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices),tracks:MediaStreamTrack[]=[]
  Object.assign(window,{practiceTracks:tracks,practiceAudio:false})
  navigator.mediaDevices.getUserMedia=async constraints=>{if(constraints?.audio!==false)throw new Error('Audio forbidden');const stream=await original(constraints);tracks.push(...stream.getTracks());return stream}
 });await page.goto('/practice/arabic/lessons/lesson-1');await page.locator('.camera-settings-disclosure>summary').click();await page.getByText(camera.diagnostics,{exact:true}).click()
}
for(const [model,hz] of [['arabic-yolov8n',10],['arabic-yolo11s-main',6]] as const)test(`PRACTICE REAL ${model} sustained 120s at existing defaults`,async({page})=>{
 let active=0,maximum=0;const results:{status:number;requestId:string|null;at:number}[]=[]
 page.on('request',r=>{if(r.url().endsWith('/predict')){active++;maximum=Math.max(maximum,active)}})
 const finish=(r:Request)=>{if(r.url().endsWith('/predict'))active--};page.on('requestfinished',finish);page.on('requestfailed',finish)
 page.on('response',r=>{if(r.url().endsWith('/predict'))results.push({status:r.status(),requestId:r.headers()['x-request-id']??null,at:Date.now()})})
 await setup(page);await page.getByRole('combobox',{name:'Recognition model',exact:true}).selectOption(model)
 await page.getByRole('button',{name:camera.start,exact:true}).click();await expect.poll(async()=>(await diagnostics(page)).succeeded).toBeGreaterThanOrEqual(10)
 const before=await diagnostics(page),start=Date.now(),memory:{seconds:number;bytes:number|null}[]=[],sampleMap=new Map<number,Sample>(),cutoff=before.samples.at(-1)?.at??0
 const collect=(data:Metrics)=>{for(const sample of data.samples)if(sample.at>cutoff)sampleMap.set(sample.at,sample)}
 expect(before.samplingCap).toBe(hz)
 while(Date.now()-start<120000){collect(await diagnostics(page));memory.push({seconds:(Date.now()-start)/1000,bytes:await page.evaluate(()=>(performance as Performance&{memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize??null)});await page.waitForTimeout(5000)}
 const seconds=(Date.now()-start)/1000,after=await diagnostics(page);collect(after);const samples=[...sampleMap.values()]
 await page.getByRole('button',{name:camera.stop,exact:true}).click();await expect.poll(()=>active).toBe(0)
 const stopped=await diagnostics(page),tracksEnded=await page.evaluate(()=>(window as unknown as {practiceTracks:MediaStreamTrack[]}).practiceTracks.every(t=>t.readyState==='ended')),detached=await page.locator('video').evaluate(v=>(v as HTMLVideoElement).srcObject===null)
 const quantile=(v:number[],q:number)=>{const s=[...v].sort((a,b)=>a-b),p=(s.length-1)*q,a=Math.floor(p),b=Math.ceil(p);return s[a]!+(s[b]!-s[a]!)*(p-a)}
 const stats=(key:keyof Omit<Sample,'at'>)=>({medianMs:quantile(samples.map(s=>s[key]),.5),p95Ms:quantile(samples.map(s=>s[key]),.95)})
 const report={model,hz,input:416,targetId:'letter.arabic.alif',startUnixMs:start,endUnixMs:start+seconds*1000,examplePrediction:before.raw,lastPrediction:after.raw,virtualCamera:true,physicalCamera:false,seconds,successful:after.succeeded-before.succeeded,failed:after.failed-before.failed,overload:after.overload-before.overload,fps:(after.succeeded-before.succeeded)/seconds,previewFps:after.previewFps,maximum,latency:{http:stats('requestMs'),capture:stats('endToEndMs'),model:stats('modelMs')},memory,sampleCount:samples.length,cleanup:{tracksEnded,detached,inFlight:stopped.inFlight,active:stopped.active,pending:active},responses:results}
 writeFileSync(path.resolve(`${process.env.PRACTICE_VALIDATION_DIR??'../.runtime/test-evidence/practice'}/${model}-practice-benchmark.json`),JSON.stringify(report,null,2))
 expect(seconds).toBeGreaterThanOrEqual(120);expect(report.failed).toBe(0);expect(report.overload).toBe(0);expect(report.successful).toBeGreaterThan(0);expect(maximum).toBe(1);expect(tracksEnded&&detached).toBe(true);expect(stopped.active).toBe(false)
})
test('PRACTICE real inference: pending target reset, retry, pause/resume, model switch and route cleanup',async({page})=>{
 let held=false,cancelled=0
 page.on('requestfailed',r=>{if(r.url().endsWith('/predict')&&r.failure()?.errorText.includes('ERR_ABORTED'))cancelled++})
 await page.route('**/api/v1/predict',async route=>{if(!held){held=true;const response=await route.fetch();await new Promise(resolve=>setTimeout(resolve,1500));try{await route.fulfill({response})}catch{/* expected cancellation */}}else await route.continue()})
 await setup(page);await page.getByRole('button',{name:camera.start,exact:true}).click();await expect.poll(()=>held).toBe(true)
 await page.getByRole('button',{name:'Next step',exact:true}).click();await expect(page.getByTestId('practice-session')).toHaveAttribute('data-target-id','letter.arabic.baa')
 await page.waitForTimeout(1800);await expect(page.getByTestId('practice-session')).toHaveAttribute('data-recognition-state','idle');await expect(page.locator('.stable-name')).toHaveText('—');await expect(page.getByTestId('camera-box')).toHaveCount(0)
 const ended=await page.evaluate(()=>(window as unknown as {practiceTracks:MediaStreamTrack[]}).practiceTracks.every(t=>t.readyState==='ended'));expect(ended).toBe(true);expect(cancelled).toBeGreaterThan(0)
 await page.getByText(camera.diagnostics,{exact:true}).click();await page.getByRole('button',{name:camera.start,exact:true}).click();await expect.poll(async()=>(await diagnostics(page)).succeeded).toBeGreaterThanOrEqual(8)
 for(let i=0;i<3;i++){await page.getByRole('button',{name:camera.pause,exact:true}).click();await expect(page.getByTestId('practice-session')).toHaveAttribute('data-recognition-state','paused');await expect(page.locator('.stability-progress progress')).toHaveAttribute('value','0');await page.getByRole('button',{name:camera.resume,exact:true}).click()}
 await page.locator('.camera-settings-disclosure>summary').click();await page.getByRole('combobox',{name:'Recognition model',exact:true}).selectOption('arabic-yolo11s-main');await expect(page.locator('.stability-progress progress')).toHaveAttribute('value','0');await expect.poll(async()=>(await diagnostics(page)).raw?.modelId).toBe('arabic-yolo11s-main')
 await page.getByRole('button',{name:practice.retry,exact:true}).click();await expect(page.getByTestId('practice-session')).toHaveAttribute('data-recognition-state','idle');await expect(page.locator('.stable-name')).toHaveText('—')
 await page.getByRole('button',{name:camera.start,exact:true}).click();await expect.poll(()=>page.locator('video').evaluate(v=>(v as HTMLVideoElement).srcObject!==null)).toBe(true);await page.getByRole('link',{name:practice.exit,exact:true}).click();await expect(page).toHaveURL(/\/practice$/);await expect(page.locator('video')).toHaveCount(0);await expect.poll(()=>page.evaluate(()=>(window as unknown as {practiceTracks:MediaStreamTrack[]}).practiceTracks.every(t=>t.readyState==='ended'))).toBe(true)
 writeFileSync(path.resolve(process.env.PRACTICE_VALIDATION_DIR??'../.runtime/test-evidence/practice','practice-reset.json'),JSON.stringify({realInference:true,delayedResponse:true,pendingRequestCancelled:cancelled>0,lateTargetPredictionDiscarded:true,tracksEnded:ended,pauseResumeCycles:3,modelSwitchRecovered:true},null,2))
})
test('PRACTICE injected backend 503 and 429 recover through existing session without grading',async({page})=>{
 let calls=0
 await page.route('**/api/v1/predict',async route=>{calls++;if(calls<=2)await route.fulfill({status:calls===1?503:429,headers:{'Retry-After':'1','X-Request-Id':`test-${calls}`},json:{error:{code:calls===1?'model_unavailable':'overloaded',message:'TEST failure',requestId:`test-${calls}`}}});else await route.continue()})
 await setup(page);await page.getByRole('button',{name:camera.start,exact:true}).click();await expect(page.getByTestId('practice-session')).toHaveAttribute('data-recognition-state','backend_unavailable');await expect.poll(async()=>(await diagnostics(page)).succeeded).toBeGreaterThan(0);expect((await diagnostics(page)).overload).toBe(1);await expect(page.getByTestId('practice-session')).toHaveAttribute('data-assessment-state','assessment_unavailable');await page.getByRole('button',{name:camera.stop,exact:true}).click()
})

