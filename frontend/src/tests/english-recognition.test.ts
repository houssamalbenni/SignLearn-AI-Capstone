import {afterEach,expect,it,vi} from 'vitest'
import {predictImage} from '../services/api'
import type {Prediction} from '../types/api'
const file=new File(['image'],'f.jpg',{type:'image/jpeg'})
function response(overrides:Partial<Prediction>={}):Prediction{return {requestId:'test-only',modelId:'english-asl-yolov8n',modelVersion:'sha256:test',language:'en',detectionStatus:'detected',image:{width:10,height:10},detections:[{classId:5,className:'F',confidence:.8,boundingBox:[1,1,9,9]}],timingMs:{decode:0,inference:1,total:1},...overrides}}
afterEach(()=>vi.unstubAllGlobals())
it('sends English taxonomy and 320 pixels independently of UI language',async()=>{
 const fetch=vi.fn().mockResolvedValue(new Response(JSON.stringify(response()),{status:200}));vi.stubGlobal('fetch',fetch)
 await predictImage(file,1,new AbortController().signal,'english-asl-yolov8n',416,'webcam')
 const form=fetch.mock.calls[0]![1].body as FormData;expect(form.get('language')).toBe('en');expect(form.get('imageSize')).toBe('320');expect(form.get('modelId')).toBe('english-asl-yolov8n')
})
it.each([{language:'ar'},{modelId:'arabic-yolov8n'},{detections:[{classId:5,className:'haa',confidence:.8,boundingBox:[1,1,9,9]}]}])('rejects crossed taxonomy or model identity %j',async value=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify(response(value as Partial<Prediction>)),{status:200})))
 await expect(predictImage(file,1,new AbortController().signal,'english-asl-yolov8n')).rejects.toMatchObject({code:'model_mismatch'})
})
it('keeps no detection distinct from no hand',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify(response({detectionStatus:'no_detection',detections:[]})),{status:200})))
 expect((await predictImage(file,1,new AbortController().signal,'english-asl-yolov8n')).detectionStatus).toBe('no_detection')
})
