import {describe,it,expect} from 'vitest'
import {demoComparison} from './ExperimentalMatch'
import type {CameraState} from '../camera/session'
const view=(name:string,confidence=.9)=>({status:'active',error:null,stable:{classId:1},raw:{detections:[{classId:1,className:name,confidence}]}} as CameraState)
describe('experimental local demo comparison',()=>{
 it('compares genuine observed labels with the unchanged target',()=>{expect(demoComparison(view('C'),'C').state).toBe('true');expect(demoComparison(view('F'),'C').state).toBe('false')})
 it('does not convert no detections, low confidence or unsupported targets into FALSE',()=>{expect(demoComparison(null,'C').state).toBe('retry');expect(demoComparison(view('C',.2),'C').state).toBe('retry');expect(demoComparison(view('C'),null).state).toBe('retry')})
 it('rejects paused, failed and unstabilized observations',()=>{expect(demoComparison({...view('C'),status:'paused'},'C').state).toBe('retry');expect(demoComparison({...view('C'),stable:null},'C').state).toBe('retry')})
})
