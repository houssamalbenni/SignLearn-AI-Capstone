import { defineConfig } from '@playwright/test'
import path from 'node:path'
import { existsSync } from 'node:fs'
const fixture=path.resolve('../.runtime/camera/hand-loop.y4m')
if(!existsSync(fixture)) throw new Error('Generate the authorized Y4M fixture before camera tests. No physical-camera fallback is allowed.')
export default defineConfig({
  testDir:'./e2e/camera',testMatch:'camera.spec.ts',workers:1,fullyParallel:false,timeout:60000,
  expect:{timeout:15000},reporter:[['list'],['json',{outputFile:'../.runtime/test-evidence/camera-browser.json'}]],
  outputDir:'../.runtime/playwright-camera',
  use:{baseURL:'http://127.0.0.1:5173',channel:'chrome',headless:true,permissions:['camera'],
    launchOptions:{args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',`--use-file-for-fake-video-capture=${fixture}`]},
    screenshot:'only-on-failure',trace:'retain-on-failure'},
})
