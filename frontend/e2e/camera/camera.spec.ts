import { test, expect } from '@playwright/test'
import type { Request as PlaywrightRequest } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mkdirSync,writeFileSync } from 'node:fs'
import path from 'node:path'
import en from '../../src/locales/en/camera.json' with {type:'json'}
import ar from '../../src/locales/ar/camera.json' with {type:'json'}
import type { CameraState } from '../../src/features/camera/session'
const output=path.resolve('../.runtime/browser-shots/camera');mkdirSync(output,{recursive:true});mkdirSync(path.resolve('../.runtime/test-evidence'),{recursive:true})
type Diagnostic=CameraState['metrics'] & {samples:CameraState['samples'];status:string;active:boolean;raw:CameraState['raw'];stable:CameraState['stable'];mirror:boolean}

test('REAL models and VIRTUAL camera: pending switch, repeated switches, metrics reset and recovery',async({page})=>{
 let concurrent=0,maximum=0,held=false,cancelled=0
 page.on('request',r=>{if(r.url().endsWith('/predict')){concurrent++;maximum=Math.max(maximum,concurrent)}})
 const finish=(r:PlaywrightRequest)=>{if(r.url().endsWith('/predict'))concurrent--}
 page.on('requestfinished',finish);page.on('requestfailed',finish)
 page.on('requestfailed',r=>{if(r.url().endsWith('/predict')&&r.failure()?.errorText.includes('ERR_ABORTED'))cancelled++})
 await page.route('**/api/v1/predict',async route=>{
  if(!held){held=true;const response=await route.fetch();await new Promise(resolve=>setTimeout(resolve,1000));try{await route.fulfill({response})}catch{/* client cancelled */}}
  else await route.continue()
 })
 await page.goto('/recognition?mode=camera')
 await page.locator('.camera-settings-disclosure>summary').click()
 await page.getByText(en.diagnostics,{exact:true}).click()
 await page.getByRole('button',{name:en.start,exact:true}).click()
 await expect.poll(()=>held).toBe(true)
 const select=page.getByRole('combobox',{name:'Recognition model',exact:true})
 await select.selectOption('arabic-yolo11s-main')
 await expect(page.locator('progress')).toHaveAttribute('value','0')
 const read=async()=>JSON.parse((await page.getByTestId('camera-diagnostics').getAttribute('data-metrics'))!) as Diagnostic
 const records=[]
 for(const model of ['arabic-yolo11s-main','arabic-yolov8n','arabic-yolo11s-main','arabic-yolov8n','arabic-yolo11s-main','arabic-yolov8n']){
  await select.selectOption(model)
  await expect.poll(async()=>(await read()).raw?.modelId).toBe(model)
  const current=await read();expect(current.succeeded).toBeGreaterThan(0);records.push({model,succeeded:current.succeeded,rawModel:current.raw?.modelId})
 }
 const cancellationsDuringSwitching=cancelled
 expect(cancellationsDuringSwitching).toBeGreaterThan(0)
 await page.getByRole('button',{name:en.stop,exact:true}).click()
 await expect.poll(()=>concurrent).toBe(0)
 expect(maximum).toBe(1);expect((await read()).raw).toBeNull()
 expect(await page.locator('video').evaluate(v=>(v as HTMLVideoElement).srcObject)).toBeNull()
 writeFileSync(path.resolve('../.runtime/test-evidence/switching-browser.json'),JSON.stringify({records,maximum,stopped:true,pendingRequestCancelled:cancellationsDuringSwitching>0,cancellationsDuringSwitching},null,2))
})

for(const locale of ['en','ar'] as const) for(const width of [375,768,1024,1440]) {
  test(`VIRTUAL camera + REAL checkpoint: ${locale} ${width}px`,async({page})=> {
    const t=locale==='en'?en:ar
    const errors:string[]=[]
    page.on('pageerror',error=>errors.push(error.message))
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
    await page.setViewportSize({width,height:1000})
    await page.addInitScript(language=>{
      localStorage.setItem('signlearn.language',language)
      const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
      const tracked:MediaStreamTrack[]=[]
      Object.assign(window,{cameraTestTracks:tracked,cameraTestRequests:0})
      navigator.mediaDevices.getUserMedia=async constraints=>{
        if(constraints?.audio!==false) throw new Error('Audio must not be requested')
        const state=window as unknown as {cameraTestRequests:number}
        state.cameraTestRequests++
        const stream=await original(constraints);tracked.push(...stream.getTracks());return stream
      }
    },locale)
    await page.goto('/recognition')
    await page.getByRole('button',{name:t.liveMode,exact:true}).click()
    expect(await page.evaluate(()=>(window as unknown as {cameraTestRequests:number}).cameraTestRequests)).toBe(0)
    await page.getByRole('button',{name:t.start,exact:true}).click()
    await expect(page.getByRole('button',{name:t.pause,exact:true})).toBeVisible()
    await page.getByText(t.diagnostics,{exact:true}).click()
    await expect.poll(async()=>JSON.parse((await page.getByTestId('camera-diagnostics').getAttribute('data-metrics'))!).succeeded).toBeGreaterThanOrEqual(8)
    await expect.poll(async()=>JSON.parse((await page.getByTestId('camera-diagnostics').getAttribute('data-metrics'))!).stable?.className).toBe('ain')
    await expect(page.getByRole('progressbar',{name:t.matching,exact:true})).toHaveAttribute('value','8')
    if(width===375){
      const preview=await page.getByTestId('camera-stage').boundingBox()
      const label=await page.locator('.stable-name').boundingBox()
      expect(label!.y-(preview!.y+preview!.height)).toBeLessThan(190)
    }
    // Read geometry and the corresponding prediction in one browser task: the
    // inference loop can replace overlay nodes between awaited locator reads.
    const geometry=await page.evaluate(()=>{
      const metrics=JSON.parse(document.querySelector('[data-testid="camera-diagnostics"]')!.getAttribute('data-metrics')!) as Diagnostic
      const stage=document.querySelector('[data-testid="camera-stage"]')!.getBoundingClientRect()
      const boxes=[...document.querySelectorAll('[data-testid="camera-box"]')].map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})
      return {metrics,stage:{x:stage.x,y:stage.y,width:stage.width,height:stage.height},boxes}
    })
    expect(geometry.boxes).toHaveLength(geometry.metrics.raw!.detections.length)
    for(const [index,detection] of geometry.metrics.raw!.detections.entries()) {
      const box=geometry.boxes[index]!,stage=geometry.stage,input=geometry.metrics.raw!.image
      const left=geometry.metrics.mirror?(input.width-detection.boundingBox[2])/input.width:detection.boundingBox[0]/input.width
      expect(box.width).toBeGreaterThan(0)
      expect(Math.abs(box.x-(stage.x+left*stage.width))).toBeLessThan(3)
      expect(Math.abs(box.y-(stage.y+detection.boundingBox[1]/input.height*stage.height))).toBeLessThan(3)
    }
    await page.getByText(t.settings,{exact:true}).click()
    await page.getByRole('checkbox',{name:t.mirror,exact:true}).uncheck()
    await expect(page.locator('video')).toHaveCSS('transform','none')
    const bounds=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}))
    expect(bounds.scroll).toBeLessThanOrEqual(bounds.width+1)
    const accessibility=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
    expect(accessibility.violations,JSON.stringify(accessibility.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})))).toEqual([])
    await page.getByRole('heading',{level:1}).click()
    await page.screenshot({path:path.join(output,`live-${locale}-${width}.png`),fullPage:true})
    await page.getByRole('button',{name:t.pause,exact:true}).click()
    await expect(page.getByRole('progressbar',{name:t.matching,exact:true})).toHaveAttribute('value','0')
    await expect(page.getByTestId('camera-box')).toHaveCount(0)
    const paused=JSON.parse((await page.getByTestId('camera-diagnostics').getAttribute('data-metrics'))!).succeeded
    const previewBefore=JSON.parse((await page.getByTestId('camera-diagnostics').getAttribute('data-metrics'))!).previewFrames
    await page.waitForTimeout(1100)
    expect(JSON.parse((await page.getByTestId('camera-diagnostics').getAttribute('data-metrics'))!).succeeded).toBe(paused)
    expect(JSON.parse((await page.getByTestId('camera-diagnostics').getAttribute('data-metrics'))!).previewFrames).toBeGreaterThan(previewBefore)
    await page.getByRole('button',{name:t.resume,exact:true}).click()
    await expect.poll(async()=>JSON.parse((await page.getByTestId('camera-diagnostics').getAttribute('data-metrics'))!).succeeded).toBeGreaterThan(paused)
    await page.getByRole('button',{name:t.stop,exact:true}).click()
    await expect.poll(()=>page.evaluate(()=>(window as unknown as {cameraTestTracks:MediaStreamTrack[]}).cameraTestTracks.every(track=>track.readyState==='ended'))).toBe(true)
    expect(await page.locator('video').evaluate(element=>(element as HTMLVideoElement).srcObject)).toBeNull()
    expect(errors).toEqual([])
  })
}

test('VIRTUAL camera: mode switch and navigation release all tracks',async({page})=> {
  await page.addInitScript(()=>{
    const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices),tracks:MediaStreamTrack[]=[]
    Object.assign(window,{cameraTestTracks:tracks})
    navigator.mediaDevices.getUserMedia=async constraints=>{const stream=await original(constraints);tracks.push(...stream.getTracks());return stream}
  })
  await page.goto('/recognition');await page.getByRole('button',{name:en.liveMode,exact:true}).click();await page.getByRole('button',{name:en.start,exact:true}).click()
  await expect(page.getByRole('button',{name:en.stop,exact:true})).toBeVisible()
  await page.getByRole('button',{name:en.uploadMode,exact:true}).click()
  await expect.poll(()=>page.evaluate(()=>(window as unknown as {cameraTestTracks:MediaStreamTrack[]}).cameraTestTracks.every(track=>track.readyState==='ended'))).toBe(true)
  await page.getByRole('button',{name:en.liveMode,exact:true}).click();await page.getByRole('button',{name:en.start,exact:true}).click()
  await expect(page.getByRole('button',{name:en.pause,exact:true})).toBeVisible()
  await page.getByRole('navigation').getByRole('link',{name:'Home',exact:true}).click()
  await expect.poll(()=>page.evaluate(()=>(window as unknown as {cameraTestTracks:MediaStreamTrack[]}).cameraTestTracks.every(track=>track.readyState==='ended'))).toBe(true)
})

test('MOCKED permission denial: explicit start only, no camera or prediction request',async({page})=> {
  let predictions=0
  page.on('request',request=>{if(request.url().endsWith('/api/v1/predict'))predictions++})
  await page.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('test-only denial','NotAllowedError')}})
  await page.goto('/recognition');await page.getByRole('button',{name:en.liveMode,exact:true}).click()
  await page.getByRole('button',{name:en.start,exact:true}).click()
  await expect(page.getByRole('alert')).toContainText('Camera permission was denied')
  expect(predictions).toBe(0)
  await expect(page.getByText('Backend status: Ready',{exact:true})).toBeVisible()
})

test('VIRTUAL camera: simulated hidden-tab and disconnect events suspend and clean up',async({page})=> {
  await page.goto('/recognition');await page.getByRole('button',{name:en.liveMode,exact:true}).click();await page.getByRole('button',{name:en.start,exact:true}).click()
  await expect(page.getByRole('button',{name:en.pause,exact:true})).toBeVisible()
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))})
  await expect(page.getByRole('status')).toHaveText(en.hidden)
  await expect(page.getByTestId('camera-box')).toHaveCount(0)
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'))})
  await expect(page.getByRole('status')).toHaveText(en.hidden)
  await page.getByRole('button',{name:en.resume,exact:true}).click()
  await expect(page.getByRole('button',{name:en.pause,exact:true})).toBeVisible()
  await page.evaluate(()=>{const video=document.querySelector('video') as HTMLVideoElement;(video.srcObject as MediaStream).getVideoTracks()[0]!.dispatchEvent(new Event('ended'))})
  await expect(page.getByRole('alert')).toContainText('The camera disconnected')
  expect(await page.locator('video').evaluate(video=>(video as HTMLVideoElement).srcObject)).toBeNull()
})

test('VIRTUAL camera qualifies activity XP only after time and explicit completion',async({page})=>{
 await page.goto('/learn/arabic/alif');await page.locator('main img').first().waitFor();await expect.poll(()=>page.evaluate(()=>(JSON.parse(localStorage.getItem('signlearn.sign-learning.v1')??'{}').game?.events??[]).reduce((n:number,e:{xp:number})=>n+e.xp,0))).toBe(5)
 await page.goto('/practice/arabic/alif');await page.getByRole('button',{name:en.start,exact:true}).click();await page.locator('.camera-diagnostics>summary').click();await expect.poll(async()=>JSON.parse((await page.getByTestId('camera-diagnostics').getAttribute('data-metrics'))!).succeeded).toBeGreaterThan(4)
 const xp=()=>page.evaluate(()=>(JSON.parse(localStorage.getItem('signlearn.sign-learning.v1')??'{}').game?.events??[]).reduce((n:number,e:{xp:number})=>n+e.xp,0));expect(await xp()).toBe(5)
 await expect(page.locator('.practice-completion button')).toBeEnabled({timeout:45000});expect(await xp()).toBe(5)
 await page.getByRole('button',{name:en.stop,exact:true}).click();await page.locator('.practice-completion button').click();await expect.poll(xp).toBe(15);await expect(page.locator('.practice-completion button')).toBeDisabled();await page.reload();expect(await xp()).toBe(15);expect(await page.locator('video').evaluate(v=>(v as HTMLVideoElement).srcObject)).toBeNull()
})
