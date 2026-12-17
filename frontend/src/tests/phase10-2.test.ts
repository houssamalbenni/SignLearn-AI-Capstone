import {describe,it,expect} from 'vitest'
import {previewEnabled,previewImages,validatePreviewAssets} from '../features/preview/data'
import {validateEducation,hasApprovedMedia} from '../data/educational'
import {bundledEducation} from '../data/educationalCatalog'
const candidate={id:'ar-illustration-alif',letterId:'letter.arabic.alif',src:'/_educational-preview/ar-illustration-alif.svg',sourceUrl:'https://data.mendeley.com/datasets/f63xhm286w/1',license:'CC BY 4.0',author:'Dataset author',convention:'ArSL21L; not Lebanese-verified',changes:'Hand silhouette vector trace; pending manual correction',selected:true}
describe('Educational preview isolation and illustration validation',()=>{
 it('normal/test mode exposes no candidate assets or query-string override',()=>{expect(previewEnabled).toBe(false);expect(previewImages('letter.arabic.alif')).toEqual([])})
 it('validates licensed candidate metadata without manufacturing approval',()=>{const result=validatePreviewAssets([candidate]);expect(result).toEqual([candidate]);expect(result[0]).not.toHaveProperty('educationalApproved',true)})
 it('accepts the exact CC BY-SA 4.0 license for reused English drawings',()=>{expect(validatePreviewAssets([{...candidate,id:'en-c',letterId:'letter.english.c',src:'/_educational-preview/en-illustration-c.png',license:'CC BY-SA 4.0'}]).map(asset=>asset.license)).toEqual(['CC BY-SA 4.0'])})
 it.each(['javascript:alert(1)','http://example.com','/local'])('rejects unsafe source URL %s',url=>{expect(()=>validatePreviewAssets([{...candidate,sourceUrl:url}])).toThrow()})
 it.each(['/team_package/model.pt','/_educational-preview/../../model.png','https://remote/image.png','/_educational-preview/photo.jpg'])('rejects non-allowlisted media source %s',src=>{expect(()=>validatePreviewAssets([{...candidate,src}])).toThrow()})
 it('rejects duplicate IDs, incomplete records and unknown license',()=>{expect(()=>validatePreviewAssets([candidate,candidate])).toThrow();expect(()=>validatePreviewAssets([{}])).toThrow();expect(()=>validatePreviewAssets([{...candidate,license:'free internet'}])).toThrow()})
 it('preserves all54 unapproved student entries and56 unverified lexical AI associations',()=>{const catalog=validateEducation(bundledEducation);expect(catalog.letters).toHaveLength(54);expect(catalog.letters.every(l=>!hasApprovedMedia(l)&&l.image===null)).toBe(true);expect(catalog.mappings).toHaveLength(56);expect(catalog.mappings.every(m=>m.status==='proposed'&&m.classes.length===1&&!!m.evidenceSource&&!m.recognitionAvailable)).toBe(true)})
})
