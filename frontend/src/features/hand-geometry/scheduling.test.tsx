import {act,renderHook} from '@testing-library/react'
import {afterEach,describe,it,expect,vi} from 'vitest'
import {useHandGeometry} from './useHandGeometry'
class FakeWorker{
 static instances:FakeWorker[]=[]
 onmessage:((event:{data:unknown})=>void)|null=null
 onerror:(()=>void)|null=null
 postMessage=vi.fn()
 terminate=vi.fn()
 constructor(){FakeWorker.instances.push(this)}
 ready(){this.onmessage?.({data:{type:'ready'}})}
 result(at:number){this.onmessage?.({data:{type:'result',at,latencyMs:137,result:{landmarks:[],worldLandmarks:[],handedness:[]}}})}
}
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();FakeWorker.instances=[]})
function setup(){vi.useFakeTimers({toFake:['setTimeout','clearTimeout','performance']});vi.stubGlobal('Worker',FakeWorker);const close=vi.fn();vi.stubGlobal('createImageBitmap',vi.fn(async()=>({close})));const video={current:{readyState:2,currentTime:1,videoWidth:300,videoHeight:300} as HTMLVideoElement};const hook=renderHook(({running})=>useHandGeometry(video,running),{initialProps:{running:true}});return {...hook,video,worker:FakeWorker.instances[0]!,close}}
describe('worker scheduling and cleanup; mocked worker, no AI accuracy claim',()=>{
 it('never queues frames while one inference is active',async()=>{const h=setup();act(()=>h.worker.ready());await act(async()=>vi.advanceTimersByTimeAsync(0));expect(h.worker.postMessage).toHaveBeenCalledTimes(2);h.video.current.currentTime=2;await act(async()=>vi.advanceTimersByTimeAsync(500));expect(h.worker.postMessage).toHaveBeenCalledTimes(2);h.unmount()})
 it('continues immediately after a slow result while respecting the 8 Hz maximum',async()=>{const h=setup();act(()=>h.worker.ready());await act(async()=>vi.advanceTimersByTimeAsync(0));await act(async()=>vi.advanceTimersByTimeAsync(137));h.video.current.currentTime=2;act(()=>h.worker.result(0));await act(async()=>vi.advanceTimersByTimeAsync(0));expect(h.worker.postMessage).toHaveBeenCalledTimes(3);h.video.current.currentTime=3;act(()=>h.worker.result(137));await act(async()=>vi.advanceTimersByTimeAsync(124));expect(h.worker.postMessage).toHaveBeenCalledTimes(3);await act(async()=>vi.advanceTimersByTimeAsync(1));expect(h.worker.postMessage).toHaveBeenCalledTimes(4);h.unmount()})
 it('terminates and cancels timers on pause/stop',async()=>{const h=setup();act(()=>h.worker.ready());await act(async()=>vi.advanceTimersByTimeAsync(0));h.rerender({running:false});expect(h.result.current.status).toBe('off');expect(h.worker.terminate).toHaveBeenCalledTimes(1);const before=h.worker.postMessage.mock.calls.length;await act(async()=>vi.advanceTimersByTimeAsync(30000));expect(h.worker.postMessage).toHaveBeenCalledTimes(before);h.unmount()})
 it('fails safely on a worker deadline without scheduling more frames',async()=>{const h=setup();act(()=>h.worker.ready());await act(async()=>vi.advanceTimersByTimeAsync(0));await act(async()=>vi.advanceTimersByTimeAsync(3000));expect(h.result.current.status).toBe('error');expect(h.worker.terminate).toHaveBeenCalledTimes(1);h.video.current.currentTime=2;h.worker.result(1);await act(async()=>vi.advanceTimersByTimeAsync(1000));expect(h.worker.postMessage).toHaveBeenCalledTimes(2);h.unmount()})
 it('closes a late image bitmap after unmount',async()=>{const h=setup();let finish!:(bitmap:{close:()=>void})=>void;vi.stubGlobal('createImageBitmap',vi.fn(()=>new Promise(resolve=>{finish=resolve})));act(()=>h.worker.ready());await act(async()=>vi.advanceTimersByTimeAsync(0));h.unmount();await act(async()=>finish({close:h.close}));expect(h.close).toHaveBeenCalledOnce();expect(h.worker.postMessage).toHaveBeenCalledTimes(1)})
})
