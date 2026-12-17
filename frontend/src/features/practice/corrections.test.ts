import {afterEach,describe,it,expect,vi} from 'vitest'
import {measuredCorrections} from './corrections'
import type {Difference} from '../hand-geometry/templates'
afterEach(()=>vi.unstubAllGlobals())
describe('structured correction client privacy and source labels',()=>{
 it('sends only target language and measured differences',async()=>{let payload:Record<string,unknown>={};vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{payload=JSON.parse(init.body);return new Response(JSON.stringify({tips:['Straighten your index finger.'],source:'rule-based',fallback_reason:'not-configured'}),{status:200})}));const difference={kind:'extend',finger:'index',measured:.2,reference:.9,image:'MUST NEVER BE SENT',confidence:.99} as Difference;const r=await measuredCorrections('letter.english.c','en',[difference],new AbortController().signal);expect(r.source).toBe('rule-based');expect(payload).toEqual({target_id:'letter.english.c',language:'en',differences:[{kind:'extend',finger:'index',measured:.2,reference:.9}]})})
 it('rejects an invalid provider source rather than labeling it actual GenAI',async()=>{vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({tips:[],source:'unknown'}))));await expect(measuredCorrections('letter.english.c','en',[],new AbortController().signal)).rejects.toThrow('Invalid correction response')})
 it('accepts an explicitly labeled local LLM response',async()=>{vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({tips:['Please straighten your index finger.'],source:'local-llm',fallback_reason:null}))));expect((await measuredCorrections('letter.english.c','en',[],new AbortController().signal)).source).toBe('local-llm')})
})
