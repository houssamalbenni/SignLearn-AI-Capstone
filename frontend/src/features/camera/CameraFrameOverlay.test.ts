import {describe,it,expect} from 'vitest'
import {containedFrame} from './CameraFrameOverlay'
describe('camera overlays exclude video letterboxing',()=>{
 it('centres square frame inside landscape stage',()=>{expect(containedFrame(600,380,300,300)).toEqual({left:110,top:0,width:380,height:380})})
 it('centres landscape frame inside square stage',()=>{expect(containedFrame(400,400,640,480)).toEqual({left:0,top:50,width:400,height:300})})
 it('preserves full-frame and intentional fill layouts',()=>{expect(containedFrame(640,480,640,480)).toEqual({left:0,top:0,width:640,height:480});expect(containedFrame(500,300,300,300,true)).toEqual({left:0,top:0,width:500,height:300})})
})
