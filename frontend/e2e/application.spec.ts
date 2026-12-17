import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import en from '../src/locales/en/common.json' with { type: 'json' }
import ar from '../src/locales/ar/common.json' with { type: 'json' }
import type { Prediction } from '../src/types/api'
import fixture from '../src/tests/fixtures/prediction.json' with { type: 'json' }

const photo = path.resolve('../tests/fixtures/private/correct_1.jpg')
const shots = path.resolve('../.runtime/browser-shots/api')
mkdirSync(shots, { recursive: true })

for (const locale of ['en', 'ar'] as const) {
  for (const width of [375,768,1024,1440]) {
    test(`REAL backend: ${locale} at ${width}px, all five pages and prediction`, async ({ page }) => {
      const strings = locale === 'en' ? en : ar
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
      await page.setViewportSize({width,height:1000})
      await page.addInitScript(language => localStorage.setItem('signlearn.language',language),locale)
      const pages = [['/','home'],['/recognition','recognition'],['/models','models'],['/classes','classes'],['/status','status']] as const
      for (const [url,name] of pages) {
        await page.goto(url)
        await expect(page.locator('html')).toHaveAttribute('lang',locale)
        await expect(page.locator('html')).toHaveAttribute('dir',locale === 'ar' ? 'rtl' : 'ltr')
        await expect(page.getByRole('heading',{level:1})).toBeVisible()
        if (name === 'home' && width < 850) {
          await page.getByRole('button',{name:strings.menu,exact:true}).click()
          await expect(page.getByRole('navigation',{name:strings.menu,exact:true}).getByRole('link',{name:strings.nav.lab,exact:true})).toBeVisible()
          await page.getByRole('button',{name:strings.menu,exact:true}).click()
        }
        if (name === 'models') await expect(page.locator('.model-card')).toHaveCount(4)
        if (name === 'classes') await expect(page.locator('.class-tile')).toHaveCount(32)
        if (name === 'status') await expect(page.getByText(strings.status.modelReady,{exact:true})).toBeVisible()
        if (name === 'recognition') {
          await page.getByLabel(strings.lab.fileLabel,{exact:true}).setInputFiles(photo)
          await expect(page.getByAltText(strings.lab.preview)).toBeVisible()
          const analyze = page.getByRole('button',{name:strings.lab.analyze,exact:true})
          await expect(analyze).toBeEnabled()
          const responsePromise = page.waitForResponse(response => response.url().endsWith('/api/v1/predict') && response.request().method() === 'POST')
          await analyze.click()
          const response = await responsePromise
          if(response.status()!==200){
            const body=await response.json().catch(()=>null),rawCode=body?.error?.code
            const evidence={status:response.status(),code:typeof rawCode==='string'&&/^[a-z0-9_]+$/.test(rawCode)?rawCode:'unknown',requestId:response.headers()['x-request-id']??null,timing:response.request().timing(),endpoint:'/api/v1/predict'}
            await test.info().attach('sanitized-prediction-http-failure',{body:JSON.stringify(evidence,null,2),contentType:'application/json'})
          }
          expect(response.status()).toBe(200)
          const result = await response.json() as Prediction
          expect(result.detections.length).toBeGreaterThan(0)
          const boxes = page.getByTestId('detection-box')
          await expect(boxes).toHaveCount(result.detections.length)
          const stage = await page.getByTestId('image-stage').boundingBox()
          expect(stage).not.toBeNull()
          for (const [index,detection] of result.detections.entries()) {
            const box = await boxes.nth(index).boundingBox()
            expect(box).not.toBeNull()
            expect(Math.abs(box!.x - (stage!.x + detection.boundingBox[0]/result.image.width*stage!.width))).toBeLessThan(1.5)
            expect(Math.abs(box!.y - (stage!.y + detection.boundingBox[1]/result.image.height*stage!.height))).toBeLessThan(1.5)
            expect(Math.abs(box!.width - ((detection.boundingBox[2]-detection.boundingBox[0])/result.image.width*stage!.width))).toBeLessThan(1.5)
          }
        }
        const bounds = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, viewport: innerWidth }))
        expect(bounds.content,`${name} ${locale} ${width} overflow`).toBeLessThanOrEqual(bounds.viewport+1)
        if (width === 375 || width === 1440) {
          const accessibility = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
          expect(accessibility.violations,JSON.stringify(accessibility.violations.map(v => ({id:v.id,nodes:v.nodes.map(n => n.target)})))).toEqual([])
        }
        await page.screenshot({path:path.join(shots,`${name}-${locale}-${width}.png`),fullPage:true})
      }
      expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual(['signlearn.guest.v1','signlearn.language'])
      expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
      expect(errors).toEqual([])
    })
  }
}

test('REAL backend: multiple detections, no-detection and EXIF orientation', async ({page}) => {
  await page.goto('/recognition')
  await page.getByLabel(en.lab.fileLabel).setInputFiles(path.resolve('../tests/fixtures/private/two-historical-copies.png'))
  const analyze = page.getByRole('button',{name:en.lab.analyze,exact:true})
  await expect(analyze).toBeEnabled()
  await analyze.click()
  await expect(page.getByTestId('detection-box')).toHaveCount(2)
  await page.getByLabel(en.lab.fileLabel).setInputFiles(path.resolve('../tests/fixtures/private/empty.png'))
  await expect(analyze).toBeEnabled(); await analyze.click()
  await expect(page.getByRole('heading',{name:en.lab.noDetection,exact:true})).toBeVisible()
  await expect(page.getByTestId('detection-box')).toHaveCount(0)
  await page.getByLabel(en.lab.fileLabel).setInputFiles(path.resolve('../tests/fixtures/private/orientation6.jpg'))
  await expect(analyze).toBeEnabled()
  const responsePromise=page.waitForResponse(response => response.url().endsWith('/api/v1/predict'))
  await analyze.click()
  const result=await (await responsePromise).json() as Prediction
  expect(result.image).toEqual({width:541,height:640})
  const image=page.getByAltText(en.lab.preview)
  expect(await image.evaluate(element => ({width:(element as HTMLImageElement).naturalWidth,height:(element as HTMLImageElement).naturalHeight}))).toEqual(result.image)
})

for (const status of [400,408,413,415,422,429,503,504]) {
  test(`MOCKED browser response: HTTP ${status}`, async ({page}) => {
    await page.route('**/api/v1/predict', route => route.fulfill({status,headers:{'Content-Type':'application/json','Retry-After':'2'},body:JSON.stringify({error:{code:'test_error',message:'Do not display unlocalized server text'}})}))
    await page.goto('/recognition')
    await page.getByLabel(en.lab.fileLabel).setInputFiles(photo)
    const analyze=page.getByRole('button',{name:en.lab.analyze,exact:true})
    await expect(analyze).toBeEnabled(); await analyze.click()
    await expect(page.getByRole('alert')).toContainText(en.errors[String(status) as keyof typeof en.errors])
    if(status === 429) await expect(page.getByRole('button',{name:/Try again in/})).toBeDisabled()
  })
}

test('MOCKED browser: cancellation, stale response and immediate duplicate prevention', async ({page}) => {
  let calls=0
  await page.route('**/api/v1/predict', async route => {
    calls++
    await new Promise(resolve => setTimeout(resolve,1200))
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(fixture)}).catch(() => undefined)
  })
  await page.goto('/recognition')
  await page.getByLabel(en.lab.fileLabel).setInputFiles(photo)
  const analyze=page.getByRole('button',{name:en.lab.analyze,exact:true})
  await expect(analyze).toBeEnabled()
  await analyze.evaluate(element => { (element as HTMLButtonElement).click(); (element as HTMLButtonElement).click() })
  await expect(page.getByRole('button',{name:en.lab.cancel,exact:true})).toBeVisible()
  await page.getByRole('button',{name:en.lab.cancel,exact:true}).click()
  await expect(page.getByRole('alert')).toContainText(en.errors.cancelled)
  await page.waitForTimeout(1500)
  await expect(page.getByTestId('detection-box')).toHaveCount(0)
  expect(calls).toBe(1)
  await page.getByRole('button',{name:en.lab.reset,exact:true}).click()
  await expect(page.getByAltText(en.lab.preview)).toHaveCount(0)
})

test('MOCKED browser: offline connection never shown as healthy', async ({page}) => {
  await page.route('**/api/v1/health', route => route.abort('failed'))
  await page.goto('/status')
  await expect(page.getByText(en.status.unreachable,{exact:true})).toBeVisible()
  await expect(page.getByText(en.status.connected,{exact:true})).toHaveCount(0)
})

test('REAL backend: cross-origin retry headers are readable under bounded overload', async ({page}) => {
  await page.goto('/recognition')
  const results=await page.evaluate(async bytes => {
    return await Promise.all(Array.from({length:8}, async () => {
      const form=new FormData()
      form.append('file',new Blob([new Uint8Array(bytes)],{type:'image/jpeg'}),'hand.jpg')
      const response=await fetch('http://127.0.0.1:8000/api/v1/predict',{method:'POST',body:form,cache:'no-store'})
      await response.json()
      return {status:response.status,retryAfter:response.headers.get('Retry-After'),requestId:response.headers.get('X-Request-Id')}
    }))
  },Array.from(readFileSync(photo)))
  expect(results.some(value => value.status===429)).toBe(true)
  for(const result of results) {
    expect([200,429]).toContain(result.status)
    expect(result.requestId).toMatch(/^[0-9a-f-]+$/)
    if(result.status===429) expect(result.retryAfter).toBe('1')
  }
})
