import {mkdirSync,writeFileSync} from 'node:fs'
import path from 'node:path'
mkdirSync(path.resolve(process.env.PROGRESS_VALIDATION_DIR??'../.runtime/test-evidence/progress'),{recursive:true})
import practice from '../../src/locales/en/practice.json' with {type:'json'}
import {test,expect} from '@playwright/test'
import en from '../../src/locales/en/camera.json' with {type:'json'}
const key='signlearn.guest.v1'
test('PROGRESS VIRTUAL camera records active time only, pauses exclude time, no prediction data saved',async({page})=>{
 await page.goto('/practice/arabic/alif');await page.getByRole('button',{name:en.start,exact:true}).click();await expect(page.locator('.camera-status-row')).toContainText(en.active);await page.waitForTimeout(2400);await page.getByRole('button',{name:en.pause,exact:true}).click()
 const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).data.learning.activities.filter((a:{type:string})=>a.type==='practice'),key)
 await expect.poll(async()=>(await read()).length).toBe(1);const before=(await read())[0].durationMs;expect(before).toBeGreaterThan(1500);await page.waitForTimeout(2500);expect((await read())[0].durationMs).toBeLessThanOrEqual(before+150)
 await page.getByRole('button',{name:en.resume,exact:true}).click();await page.waitForTimeout(1800);await page.getByRole('button',{name:en.stop,exact:true}).click();await expect.poll(async()=>(await read())[0].durationMs).toBeGreaterThan(before+1000)
 const row=(await read())[0];expect(row.targetIds).toEqual(['letter.arabic.alif']);for(const forbidden of ['raw','confidence','boundingBox','image','frames','predictions','detections'])expect(row).not.toHaveProperty(forbidden)
 await page.waitForTimeout(1200);expect((await read())[0].durationMs).toBeLessThan(before+3500);await expect(page.locator('video')).toHaveJSProperty('srcObject',null);await page.getByRole('button',{name:practice.retry,exact:true}).click();await expect.poll(async()=>(await read())[0].retries).toBe(1);writeFileSync(path.resolve(process.env.PROGRESS_VALIDATION_DIR??'../.runtime/test-evidence/progress','practice-persistence.json'),JSON.stringify({virtualCamera:true,physicalCamera:false,beforePauseMs:before,final:(await read())[0],tracksDetached:await page.locator('video').evaluate(el=>(el as HTMLVideoElement).srcObject===null),pausedWaitMs:2500},null,2))
})
test('PROGRESS camera denial records no practiced activity',async({page})=>{await page.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')}});await page.goto('/practice/arabic/alif');await page.getByRole('button',{name:en.start,exact:true}).click();await expect(page.getByRole('alert')).toBeVisible();const count=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)??'{"data":{}}').data.learning?.activities.filter((a:{type:string})=>a.type==='practice').length??0,key);expect(count).toBe(0);writeFileSync(path.resolve(process.env.PROGRESS_VALIDATION_DIR??'../.runtime/test-evidence/progress','practice-denial.json'),JSON.stringify({simulatedPermissionDenial:true,practiceActivities:count,physicalCamera:false},null,2))})
