import {defineConfig} from '@playwright/test'
import base from './playwright.camera.config'
export default defineConfig({...base,testMatch:'practice-camera.spec.ts',timeout:200000,reporter:[['list'],['json',{outputFile:'../.runtime/test-evidence/practice-camera-results.json'}]],outputDir:'../.runtime/playwright-practice-camera'})
