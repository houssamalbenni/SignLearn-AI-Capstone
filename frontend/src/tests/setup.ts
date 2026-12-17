import {configure} from '@testing-library/react'
configure({asyncUtilTimeout:5000})
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import '../app/i18n'
beforeEach(() => { window.scrollTo = vi.fn() })
afterEach(() => { cleanup(); vi.useRealTimers() })

// Test-only Web Locks equivalent; production uses the browser implementation.
let learningQueue=Promise.resolve()
Object.defineProperty(navigator,'locks',{configurable:true,value:{request:(_name:string,fn:()=>unknown)=>{const task=learningQueue.then(fn);learningQueue=task.then(()=>{},()=>{});return task}}})
