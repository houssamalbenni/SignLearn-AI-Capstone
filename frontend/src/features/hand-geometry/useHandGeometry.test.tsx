import {renderHook} from '@testing-library/react'
import {describe,it,expect} from 'vitest'
import {useHandGeometry} from './useHandGeometry'
describe('landmark lifecycle without camera activation',()=>{
 it('keeps inactive snapshots referentially stable to avoid parent observer render loops',()=>{const video={current:null};const {result,rerender,unmount}=renderHook(()=>useHandGeometry(video,false));const initial=result.current;rerender();expect(result.current).toBe(initial);expect(initial.status).toBe('off');expect(initial.hands).toEqual([]);unmount()})
})
