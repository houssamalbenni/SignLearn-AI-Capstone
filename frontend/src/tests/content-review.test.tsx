import {fireEvent,render,screen} from '@testing-library/react'
import {expect,it,vi} from 'vitest'
import {bundledEducation} from '../data/educationalCatalog'
import {approvedMedia,hasApprovedMedia,hasInstructionalContent,validateEducation} from '../data/educational'
import type {EducationCatalog,ReviewStatus,Media} from '../data/educational'
import {ImageReference,LetterMedia} from '../features/learning/components/LetterMedia'
import i18n from '../app/i18n'
const catalog=()=>structuredClone(bundledEducation) as EducationCatalog
const fixture:Media={src:'/assets/educational/english/images/a.png',alt:{en:'TEST ONLY illustration',ar:'رسم للاختبار فقط'},attribution:{en:'TEST ONLY source credit',ar:'مصدر للاختبار فقط'},sourceUrl:'https://example.org/test-only',licenseStatus:'public-domain',review:{status:'approved',reviewer:'Test fixture, not real approval',date:'2026-12-15'},transcript:null}
it('records confirmed systems independently from content and all unverified AI mappings',()=>{
 const c=validateEducation(bundledEducation)
 expect(c.alphabets.map(a=>a.signLanguageSystemId)).toEqual(['lebanese-sign-language','american-sign-language'])
 expect(c.alphabets.every(a=>a.systemStatus==='confirmed')).toBe(true)
 expect(c.letters.every(l=>l.review.status!=='approved')).toBe(true)
 expect(c.mappings.every(m=>!m.recognitionAvailable&&m.status==='proposed'&&m.classes.length===1&&!!m.evidenceSource)).toBe(true)
 expect(c.letters.filter(l=>l.movement==='motion').map(l=>l.slug)).toEqual(['j','z'])
})
it.each(['missing','candidate','under-review','approved','rejected'] as ReviewStatus[])('gates %s media independently of target confirmation',status=>{
 const l=catalog().letters.find(l=>l.slug==='a')!
 l.image={...fixture,review:{...fixture.review,status}};l.contentStatus.image=status
 expect(approvedMedia(l.image)).toBe(status==='approved');expect(hasApprovedMedia(l)).toBe(status==='approved')
 const view=render(<LetterMedia letter={l}/>);expect(view.container.querySelector('img')!==null).toBe(status==='approved')
})
it('rejects fake approved statuses, invalid new review states and invalid schema versions',()=>{
 for(const mutate of [(c:EducationCatalog)=>{c.letters[0]!.contentStatus.image='approved'},(c:EducationCatalog)=>{c.letters[0]!.contentStatus.instructions='approved'},(c:EducationCatalog)=>{c.letters[0]!.review.status='reviewed' as ReviewStatus},(c:EducationCatalog)=>{c.schemaVersion=1 as 2}]){
  const c=catalog();mutate(c);expect(()=>validateEducation(c)).toThrow()
 }
})
it('does not expose candidate instructions or common mistakes as approved',()=>{
 const l=catalog().letters[0]!;l.instructions={handPosition:null,fingerPosition:null,palmOrientation:null,thumbPosition:null,movement:null,steps:[{en:'TEST ONLY',ar:'للاختبار فقط'}],tips:[]}
 l.review.status='candidate';l.contentStatus.instructions='candidate';expect(hasInstructionalContent(l)).toBe(false)
})
it('supports keyboard-native image dialog, source credit and localized labels',async()=>{
 await i18n.changeLanguage('en')
 Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:vi.fn(function(this:HTMLDialogElement){this.setAttribute('open','')})})
 Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:vi.fn(function(this:HTMLDialogElement){this.removeAttribute('open')})})
 render(<ImageReference media={fixture} enlarge/>)
 expect(screen.getByRole('img')).toHaveAttribute('loading','lazy')
 expect(screen.getByRole('link',{name:'Source and rights'})).toHaveAttribute('href',fixture.sourceUrl)
 fireEvent.click(screen.getByRole('button',{name:/Enlarge image/}));expect(screen.getByRole('dialog')).toBeInTheDocument()
 fireEvent.click(screen.getByRole('button',{name:'Close image'}));expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
