import {test,expect} from '@playwright/test'
import {mkdirSync,writeFileSync} from 'node:fs'
import path from 'node:path'
test('MOCKED registry rollback selector: explicit backup choice preserves preferences',async({page})=>{
 const response=await page.request.get('http://127.0.0.1:8000/api/v1/models'),registry=await response.json()
 registry.defaults={upload:'arabic-original-yolo11s',webcam:'arabic-original-yolo11s'}
 for(const model of registry.models){model.enabled=model.id==='arabic-original-yolo11s';model.ready=model.enabled}
 await page.route('**/api/v1/models',route=>route.fulfill({json:registry}))
 await page.addInitScript(()=>localStorage.setItem('signlearn.guest.v1',JSON.stringify({version:2,profileId:'guest',data:{preferences:{language:'en',reducedMotion:false,uploadModel:'arabic-yolo11s-main'},progress:[],results:[]}})))
 await page.goto('/recognition?mode=upload');await page.getByText('Image upload settings',{exact:true}).click()
 const select=page.getByRole('combobox',{name:'Recognition model',exact:true})
 await expect(select.locator('option[value="arabic-original-yolo11s"]')).toBeEnabled()
 await select.selectOption('arabic-original-yolo11s')
 await expect(select).toHaveValue('arabic-original-yolo11s')
 await expect(select.locator('option[value="arabic-yolo11s-main"]')).toBeDisabled()
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('signlearn.guest.v1')!).data.preferences)
 expect(saved.uploadModel).toBe('arabic-original-yolo11s')
 expect(await page.locator('video').count()).toBe(0)
})
test('REAL models: upload selection, exact identity, separate persisted preferences and reload',async({page})=>{
 const out=path.resolve('../.runtime/test-evidence');mkdirSync(out,{recursive:true})
 await page.goto('/recognition?mode=upload')
 await page.getByText('Image upload settings',{exact:true}).click()
 const select=page.getByRole('combobox',{name:'Recognition model',exact:true})
 await expect(select).toHaveValue('arabic-yolo11s-main')
 await page.getByLabel('Select image',{exact:true}).setInputFiles(path.resolve('../tests/fixtures/private/correct_1.jpg'))
 for(const model of ['arabic-yolo11s-main','arabic-yolov8n']){
  await select.selectOption(model)
  const response=page.waitForResponse(r=>r.url().endsWith('/predict')&&r.request().method()==='POST')
  await page.getByRole('button',{name:'Analyze image',exact:true}).click()
  const raw=await response;expect(raw.status()).toBe(200);const result=await raw.json()
  expect(result.modelId).toBe(model);expect(result.modelVersion).toMatch(/^sha256:[0-9a-f]{64}$/)
  writeFileSync(path.join(out,model+'-browser-upload.json'),JSON.stringify(result,null,2))
  await expect(page.getByTestId('detection-box').first()).toBeVisible()
 }
 await page.goto('/recognition?mode=camera');await page.locator('.camera-settings-disclosure>summary').click()
 await expect(page.getByRole('combobox',{name:'Recognition model',exact:true})).toHaveValue('arabic-yolov8n')
 await page.getByRole('combobox',{name:'Recognition model',exact:true}).selectOption('arabic-yolo11s-main')
 await page.reload();await page.locator('.camera-settings-disclosure>summary').click()
 await expect(page.getByRole('combobox',{name:'Recognition model',exact:true})).toHaveValue('arabic-yolo11s-main')
 expect(await page.locator('video').evaluate(v=>(v as HTMLVideoElement).srcObject)).toBeNull()
 await page.goto('/recognition?mode=upload');await page.getByText('Image upload settings',{exact:true}).click()
 await expect(page.getByRole('combobox',{name:'Recognition model',exact:true})).toHaveValue('arabic-yolov8n')
})
