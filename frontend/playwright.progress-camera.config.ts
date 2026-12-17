import {defineConfig} from '@playwright/test'
import base from './playwright.camera.config'
export default defineConfig({...base,testMatch:'progress-practice-camera.spec.ts',timeout:60000,reporter:[['list'],['json',{outputFile:'../.runtime/test-evidence/progress-camera-results.json'}]],outputDir:'../.runtime/playwright-progress-camera'})
