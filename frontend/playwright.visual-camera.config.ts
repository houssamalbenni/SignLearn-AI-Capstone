import {defineConfig} from '@playwright/test'
import base from './playwright.camera.config'
export default defineConfig({...base,testMatch:'visual-reference-camera.spec.ts',reporter:[['list'],['json',{outputFile:'../.runtime/test-evidence/visual-reference-camera.json'}]],outputDir:'../.runtime/playwright-visual-reference-camera'})
