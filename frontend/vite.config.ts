import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import {educationalPreview} from './preview-plugin'
export default defineConfig(({mode,command})=>{
 const preview=mode==='educational-preview'
 if(preview&&command==='build')throw new Error('Educational preview is local development only; use the normal student production build.')
 return {
  plugins: [react(), tailwindcss(),educationalPreview(command==='serve'&&mode!=='test'&&process.env.SIGNLEARN_CANDIDATE_PREVIEW!=='false')],
  define:preview?{'import.meta.env.VITE_API_BASE_URL':JSON.stringify('http://127.0.0.1:5174/preview-api')}:{},
  server: { host: '127.0.0.1', port: preview?5174:5173, strictPort: true,
   proxy:preview?{'/preview-api':{target:'http://127.0.0.1:8000',changeOrigin:true,rewrite:p=>p.replace(/^\/preview-api/,'')}}:undefined },
  test: { testTimeout:30000, environment: 'jsdom', setupFiles: ['./src/tests/setup.ts'], include: ['src/**/*.test.{ts,tsx}'], restoreMocks: true },
}})
