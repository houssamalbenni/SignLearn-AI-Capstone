import { act,fireEvent,render,screen,waitFor } from '@testing-library/react'
import { beforeEach,expect,it,vi } from 'vitest'
import { QueryClient,QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { App } from '../app/App'
import i18n from '../app/i18n'
import { bundledEducation } from '../data/educationalCatalog'
import { validateEducation,approvedMedia,hasInstructionalContent } from '../data/educational'
import type { EducationCatalog,Media } from '../data/educational'
import { LocalAlphabetRepository,createRepositories,RepositoryProvider } from '../data/repositories'
import type { Repositories } from '../data/repositories'
import { filterLetters } from '../features/learning/services/learning'
import { LetterMedia } from '../features/learning/components/LetterMedia'

const catalog=()=>structuredClone(bundledEducation) as EducationCatalog
function mount(route:string,repositories:Repositories=createRepositories()){
  return render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}})}><RepositoryProvider repositories={repositories}><MemoryRouter initialEntries={[route]}><App/></MemoryRouter></RepositoryProvider></QueryClientProvider>)
}
beforeEach(async()=>{await i18n.changeLanguage('en');vi.spyOn(HTMLMediaElement.prototype,'pause').mockImplementation(()=>{});vi.spyOn(HTMLMediaElement.prototype,'load').mockImplementation(()=>{})})
it('has exactly 54 unique ordered written letters, stable routes and no sign claims',()=>{
  const c=validateEducation(bundledEducation)
  expect(c.letters).toHaveLength(54);expect(new Set(c.letters.map(l=>l.id)).size).toBe(54)
  expect(c.letters.filter(l=>l.alphabetId==='alphabet.arabic').map(l=>l.character).join('')).toBe('ابتثجحخدذرزسشصضطظعغفقكلمنهوي')
  expect(c.letters.filter(l=>l.alphabetId==='alphabet.english').map(l=>l.character).join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ')
  expect(c.letters.every(l=>l.image===null&&l.video===null&&l.instructions===null&&!!l.signLanguageSystemId)).toBe(true)
  expect(c.mappings).toHaveLength(56);expect(c.mappings.every(m=>m.status==='proposed'&&m.classes.length===1&&!!m.evidenceSource&&!m.recognitionAvailable)).toBe(true)
})
it.each(['duplicate','order','character','parent','slug','names','media','instructions','taxonomy','mapping','review','system','missing'] as const)('rejects invalid %s content at runtime',kind=>{
  const c=catalog(),l=c.letters[0]!
  if(kind==='duplicate')c.letters[1]!.id=l.id
  if(kind==='order')l.order=2
  if(kind==='character')l.character='أ'
  if(kind==='parent')l.alphabetId='missing'
  if(kind==='slug')l.slug='../escape'
  if(kind==='names')l.name.ar=''
  if(kind==='media')l.image={src:'https://external/hand.png'} as Media
  if(kind==='instructions')l.instructions={steps:'bad'} as never
  if(kind==='taxonomy')c.models[0]!.classes[0]!.className='invented'
  if(kind==='mapping')c.mappings[0]!.recognitionAvailable=true
  if(kind==='review')l.review={status:'approved',reviewer:null,date:null}
  if(kind==='system')l.signLanguageSystemId='unapproved'
  if(kind==='missing')c.letters.pop()
  expect(()=>validateEducation(c)).toThrow('Invalid educational catalog')
})
it('searches characters, vocalized Arabic names, aliases and case-insensitive English names',()=>{
  const c=validateEducation(bundledEducation),ar=c.letters.filter(l=>l.alphabetId==='alphabet.arabic'),en=c.letters.filter(l=>l.alphabetId==='alphabet.english')
  for(const query of ['أ','إ','آ','أَلِف','alif','ALEFF'])expect(filterLetters(ar,query).map(l=>l.slug)).toEqual(['alif'])
  expect(filterLetters(ar,'باء')[0]?.slug).toBe('baa');expect(filterLetters(ar,'jeem')[0]?.character).toBe('ج')
  expect(filterLetters(en,'b')[0]?.character).toBe('B');expect(filterLetters(en,'BEE')[0]?.character).toBe('B')
  expect(filterLetters(en,'unmatched')).toEqual([]);expect(filterLetters(ar,'','media')).toEqual([]);expect(filterLetters(ar,'','pending')).toHaveLength(28)
})
it('uses asynchronous injected repositories and returns independent copies',async()=>{
  const original=new LocalAlphabetRepository(),all=await original.list();all[0]!.title.en='changed'
  expect((await original.list())[0]!.title.en).toBe('Arabic Alphabet')
  expect(await original.letter('alphabet.arabic','missing')).toBeNull()
  expect(await original.mappings('letter.arabic.alif')).toHaveLength(2)
  let calls=0;const replacement={list:async()=>{calls++;return original.list()},letters:original.letters.bind(original),letter:original.letter.bind(original),mappings:original.mappings.bind(original)}
  mount('/learn',{...createRepositories(),alphabets:replacement})
  expect(await screen.findByRole('heading',{name:'Learn the shape. Remember the sign.'})).toBeInTheDocument();expect(calls).toBeGreaterThanOrEqual(1)
})
it('shows a localized content error from an injected failing repository',async()=>{
  const repositories=createRepositories()
  mount('/learn',{...repositories,alphabets:{...repositories.alphabets,list:async()=>{throw new Error('private content error')},letters:async()=>[],letter:async()=>null,mappings:async()=>[]}})
  expect(await screen.findByRole('heading',{name:'The alphabet content couldn’t be loaded.'})).toBeInTheDocument()
  expect(screen.queryByText('private content error')).not.toBeInTheDocument()
})
it('clears search and filters, exposes accessible letter cards',async()=>{
  mount('/learn/arabic');await screen.findByRole('heading',{name:'Arabic Alphabet',level:1})
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'baa'}})
  expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 28')
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'nothing'}})
  expect(screen.getByRole('heading',{name:'No letters found'})).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button',{name:'Clear search'}))
  expect(screen.getByRole('status')).toHaveTextContent('Showing 28 of 28')
  fireEvent.change(screen.getByRole('combobox',{name:'Content'}),{target:{value:'media'}})
  fireEvent.click(screen.getByRole('button',{name:'Show all letters'}))
  expect(screen.getByRole('link',{name:/Alif.*Learn Sign/})).toBeInTheDocument()
})
it.each(['/learn/arabic/missing','/learn/french','/learn/english/not-a-letter'])('handles unknown route %s',async route=>{
  mount(route);expect(await screen.findByRole('heading',{name:'We couldn’t find that letter or alphabet.'})).toBeInTheDocument()
})
it('navigates first/last boundaries and preserves letter during language switching',async()=>{
  mount('/learn/english/a');await screen.findByRole('heading',{name:'A Ay'})
  expect(screen.queryByRole('link',{name:/Previous Sign/})).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('link',{name:/Next Sign/}));await screen.findByRole('heading',{name:'B Bee'})
  await act(()=>i18n.changeLanguage('ar'));expect(screen.getByRole('heading',{level:1})).toHaveTextContent('B')
  expect(document.documentElement.dir).toBe('rtl')
})
it('keeps last letter bounded, exposes provisional practice and does not invent approved content',async()=>{
  mount('/learn/english/z');await screen.findByRole('heading',{name:'Z Zed / Zee'})
  expect(screen.queryByRole('link',{name:/Next Sign/})).not.toBeInTheDocument()
  expect(screen.getByText('Experimental ASL recognition')).toBeInTheDocument()
  expect(screen.getByRole('link',{name:'Practice Sign'})).toHaveAttribute('href','/practice/english/z')
  expect(screen.queryByRole('link',{name:'Open Recognition Lab'})).not.toBeInTheDocument()
  expect(document.querySelector('img,video')).toBeNull()
})
it('supports experimental Arabic lab navigation without mapping, completion or grades',async()=>{
  mount('/learn/arabic/alif');await screen.findByRole('heading',{name:'ا Alif'})
  expect(screen.getByText(/Camera suggestions are experimental/)).toBeInTheDocument()
  expect(screen.getByRole('link',{name:'Open Recognition Lab'})).toHaveAttribute('href','/recognition?mode=upload')
  expect(screen.queryByText('How to perform the sign')).not.toBeInTheDocument()
})
const media:Media={src:'/assets/educational/arabic/images/alif.webp',alt:{en:'TEST ONLY image',ar:'صورة للاختبار فقط'},sourceUrl:'https://example.org/test-only',attribution:{en:'Test only',ar:'للاختبار فقط'},licenseStatus:'permission-granted',review:{status:'approved',reviewer:'Test reviewer',date:'2026-12-15'},transcript:{en:'Test only',ar:'للاختبار فقط'}}
it('suppresses unreviewed media/instructions and rejects unverified recognition availability',()=>{
  expect(approvedMedia({...media,licenseStatus:'pending'})).toBe(false)
  const l=catalog().letters[0]!
  expect(hasInstructionalContent(l)).toBe(false)
  l.image=media
  const view=render(<LetterMedia letter={l}/>);expect(view.container.querySelector('img')).toBeNull()
})
it('handles missing image/video resources without broken media and supports video controls',async()=>{
  const l=catalog().letters[0]!;l.signLanguageSystemId='test-only';l.image=media;l.contentStatus.image='approved'
  const view=render(<LetterMedia letter={l}/>);fireEvent.error(screen.getByRole('img'));expect(screen.queryByRole('img')).toBeNull();expect(screen.getByRole('status')).toHaveTextContent('unavailable')
  view.unmount();l.image=null;l.contentStatus.video='approved';l.video={...media,src:'/assets/educational/arabic/videos/alif.mp4'}
  render(<LetterMedia letter={l}/>);const video=document.querySelector('video')!;expect(video.controls).toBe(true);expect(video.autoplay).toBe(false)
  fireEvent.change(screen.getByRole('combobox'),{target:{value:'0.5'}});expect(video.playbackRate).toBe(.5)
  fireEvent.error(video);await waitFor(()=>expect(document.querySelector('video')).toBeNull())
})
