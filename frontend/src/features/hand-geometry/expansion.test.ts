import {describe,it,expect} from 'vitest'
import {compareTemplate} from './templates'
import templates from './templates.json'
import {matchTemporalReference,MotionCapture} from './motion'
import type {HandGeometry} from './geometry'
import fixtures from './__tests__/synthetic-geometry.json'
describe('empirical expansion and conservative handedness',()=>{
 it('adds only A D K W Y with measured radii and separate source references',()=>{const added=templates.templates.filter(t=>'thresholdMethod' in t);expect(added.map(t=>t.letterId)).toEqual(['a','d','k','w','y'].map(l=>'letter.english.'+l));for(const t of added){expect(t.referenceCount).toBe(26);expect(t.independentlyValidated).toBe(false);expect(t.radius).toBeGreaterThan(0);expect(t.references).toHaveLength(26)}})
 it('does not infer left-hand anatomy from right-hand references',()=>{const h=structuredClone(fixtures[0]!.geometry) as HandGeometry;h.handedness='Left';for(const t of templates.templates)expect(compareTemplate(t.letterId,h).available).toBe(false)})
 it('Arabic two-image references remain ineligible',()=>{for(const t of templates.templates.filter(t=>t.letterId.includes('.arabic.'))){expect(t.referenceCount).toBeLessThan(3);expect(compareTemplate(t.letterId,fixtures[0]!.geometry as HandGeometry).available).toBe(false)}})
 it('never classifies J/Z without reviewed filmed temporal references',()=>{const state=new MotionCapture('j').snapshot();expect(matchTemporalReference(state,'Right',[]).status).toBe('unavailable');expect(matchTemporalReference(state,'Left',[{target:'j',handedness:'Right',points:[],maxDistance:.1,reviewed:true,source:'TEST ONLY'}]).status).toBe('unavailable')})
})
