import { defineConfig } from '@playwright/test'
import base from './playwright.camera.config'
export default defineConfig({...base,testMatch:'benchmark.spec.ts',timeout:180000,
  reporter:[['list'],['json',{outputFile:'../.runtime/test-evidence/camera-benchmark-results.json'}]],outputDir:'../.runtime/playwright-camera-benchmark'})
