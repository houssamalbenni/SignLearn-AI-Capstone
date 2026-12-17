import {describe,it,expect} from 'vitest'
import {MotionCapture,motionHandshape,trajectoryDistance} from './motion'
import {angle,measure} from './geometry'
import type {GeometryState,HandGeometry} from './geometry'
import fixtures from './__tests__/synthetic-geometry.json'
const hand=()=>structuredClone(fixtures.find(r=>r.letterId==='letter.english.l')!.geometry) as HandGeometry
function zHand(){const h=hand();for(const f of ['middle','ring','pinky'] as const){h.extension[f]=.4;h.angles[f]=[90,70,70]}h.extension.index=.95;h.angles.index=[170,175,175];return h}
function state(h:HandGeometry,at:number):GeometryState{return {status:'ready',at,hands:[h],latencyMs:12}}
describe('SYNTHETIC landmark sequences: capture is not motion recognition',()=>{
 it('gates J and Z on relevant finger shapes',()=>{const z=zHand();expect(motionHandshape(z,'z')).toBe(true);expect(motionHandshape(z,'j')).toBe(false);const j=zHand();j.extension.index=.4;j.angles.index=[70,70,70];j.extension.pinky=.95;j.angles.pinky=[170,175,175];expect(motionHandshape(j,'j')).toBe(true)})
 it('captures whole-hand translation without subtracting the required motion',()=>{const capture=new MotionCapture('z');for(let i=0;i<20;i++){const h=zHand();h.points=h.points.map(p=>({...p,x:p.x+i*.016}));capture.update(state(h,1000+i*100),1000+i*100)}expect(capture.snapshot().pathLength).toBeGreaterThan(.8);expect(capture.snapshot().status).toBe('captured');expect(capture.snapshot().recognitionAvailable).toBe(false)})
 it('stationary hand cannot be accepted as motion',()=>{const c=new MotionCapture('z');for(let i=0;i<50;i++)c.update(state(zHand(),1000+i*100),1000+i*100);expect(c.snapshot().status).toBe('insufficient');expect(c.snapshot().recognitionAvailable).toBe(false)})
 it('random path with wrong handshape is rejected',()=>{const c=new MotionCapture('z');const h=zHand();h.angles.index=[60,60,60];h.extension.index=.3;c.update(state(h,1000),1000);expect(c.snapshot().points).toHaveLength(0)})
 it('missing, multiple, stale and interrupted observations reset capture',()=>{const c=new MotionCapture('z');c.update(state(zHand(),1000),1000);c.update({...state(zHand(),1200),hands:[]},1200);expect(c.snapshot().points).toHaveLength(0);c.update({...state(zHand(),1300),hands:[zHand(),zHand()]},1300);expect(c.snapshot().points).toHaveLength(0);c.update(state(zHand(),2000),2700);expect(c.snapshot().points).toHaveLength(0);c.update(state(zHand(),3000),3000);c.update(state(zHand(),4000),4000);expect(c.snapshot().points).toHaveLength(1)})
 it('handedness switch resets the segment',()=>{const c=new MotionCapture('z');c.update(state(zHand(),1000),1000);c.update(state({...zHand(),handedness:'Left'},1200),1200);expect(c.snapshot().points).toHaveLength(1)})
 it('temporal comparison requires ordered movement rather than one image',()=>{const a=Array.from({length:20},(_,i)=>({nx:i/10,ny:Math.sin(i/5)}));expect(trajectoryDistance(a,a)).toBe(0);expect(trajectoryDistance(a,a.slice(0,1))).toBe(Infinity);expect(trajectoryDistance(a,[...a].reverse())).toBeGreaterThan(.1)})
 it('cleanup resets a completed capture',()=>{const c=new MotionCapture('z');for(let i=0;i<50;i++)c.update(state(zHand(),1000+i*100),1000+i*100);c.update({status:'off',at:0,hands:[],latencyMs:0},7000);expect(c.snapshot().points).toHaveLength(0)})
})
describe('hand measurement primitives',()=>{
 it('measures joint angles and rejects malformed points',()=>{expect(angle({x:0,y:0,z:0},{x:1,y:0,z:0},{x:2,y:0,z:0})).toBeCloseTo(180);expect(measure([],undefined,'Right',.99,640,480)).toBeNull();const h=hand();h.points[0]!.x=NaN;expect(measure(h.points,undefined,'Right',.99,640,480)).toBeNull()})
})
