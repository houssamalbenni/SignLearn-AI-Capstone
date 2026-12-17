import {beforeEach,expect,it,vi} from 'vitest'
import {fireEvent,render,screen} from '@testing-library/react'
import {QueryClient,QueryClientProvider} from '@tanstack/react-query'
import {MemoryRouter} from 'react-router-dom'
import {App} from '../app/App'
import {bundledEducation} from '../data/educationalCatalog'
import {validateEducation} from '../data/educational'
import {validateLessons,lessonAvailability} from '../data/lessons'
import type {LessonDefinition} from '../data/lessons'
import definitions from '../content/lessons/paths.json'
import {createRepositories,LocalAlphabetRepository,LocalLessonRepository,RepositoryProvider} from '../data/repositories'
import type {Repositories} from '../data/repositories'
import i18n from '../app/i18n'
const education=()=>validateEducation(bundledEducation)
const raw=()=>structuredClone(definitions)
const valid=()=>{const e=education();return validateLessons(raw(),e.alphabets,e.letters)}
function mount(route:string,repositories:Repositories=createRepositories()){
 return render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}})}><RepositoryProvider repositories={repositories}><MemoryRouter initialEntries={[route]}><App/></MemoryRouter></RepositoryProvider></QueryClientProvider>)
}
beforeEach(async()=>{localStorage.clear();await i18n.changeLanguage('en')})
it('defines seven lessons per alphabet, with all 54 stable IDs assigned once in requested order',()=>{
 const c=valid();expect(c).toHaveLength(14)
 for(const alphabet of ['arabic','english']){
  const path=c.filter(l=>l.alphabetId===`alphabet.${alphabet}`)
  expect(path.map(l=>l.order)).toEqual([1,2,3,4,5,6,7]);expect(path.map(l=>l.id)).toEqual([1,2,3,4,5,6,7].map(n=>`lesson.${alphabet}.${String(n).padStart(2,'0')}`))
  expect(path.flatMap(l=>l.letterIds)).toEqual(education().letters.filter(l=>l.alphabetId===`alphabet.${alphabet}`).map(l=>l.id))
 }
 expect(new Set(c.flatMap(l=>l.letterIds)).size).toBe(54);expect(c.every(l=>l.contentAvailability.status==='written-preview'&&l.review.status==='candidate')).toBe(true)
 expect(c.at(-1)!.letterIds).toHaveLength(2)
})
it.each(['duplicate','missing','order','alphabet','unknown','count','route','prerequisite','media','motion','review','availability','objective','version','practice','quiz'] as const)('rejects invalid %s lesson configuration',kind=>{
 const c=raw(),l=c.lessons[0]!
 if(kind==='duplicate')l.letterIds[1]=l.letterIds[0]!
 if(kind==='missing')l.letterIds.pop()
 if(kind==='order')l.order=2
 if(kind==='alphabet')l.alphabetId='alphabet.english'
 if(kind==='unknown')l.letterIds[0]='letter.arabic.invented'
 if(kind==='count')c.lessons.pop()
 if(kind==='route')l.slug='../unsafe'
 if(kind==='prerequisite')l.prerequisiteIds.push(c.lessons[1]!.id as never)
 if(kind==='media')l.requiredMedia[0]!.letterId='letter.arabic.baa'
 if(kind==='motion')c.lessons[9]!.requiredMedia[1]!.kind='image-or-video'
 if(kind==='review')l.review.status='approved'
 if(kind==='availability')l.contentAvailability='reviewed'
 if(kind==='objective')l.objectives[0]!.ar=''
 if(kind==='version')c.schemaVersion=99
 if(kind==='practice')c.lessons[7]!.practice={mode:'experimental-arabic'}
 if(kind==='quiz')l.futureQuizId='invented' as never
 const e=education();expect(()=>validateLessons(c,e.alphabets,e.letters)).toThrow('Invalid lesson catalog')
})
it('derives availability from actual approval gates and requires video for J/Z',()=>{
 const c=education(),definition=raw().lessons[0]! as LessonDefinition,l=c.letters[0]!
 expect(lessonAvailability(definition,c.letters).approvedRequirements).toBe(0)
 l.image={src:'/assets/educational/arabic/images/alif.png',alt:{en:'TEST ONLY',ar:'للاختبار فقط'},attribution:{en:'TEST ONLY',ar:'للاختبار فقط'},sourceUrl:'https://example.org/fixture',licenseStatus:'public-domain',review:{status:'candidate',reviewer:null,date:null},transcript:null};l.contentStatus.image='candidate'
 expect(lessonAvailability(definition,c.letters).status).toBe('written-preview')
 l.image.review={status:'approved',reviewer:'TEST ONLY',date:'2026-12-15'};l.contentStatus.image='approved'
 expect(lessonAvailability(definition,c.letters).approvedRequirements).toBe(1);expect(lessonAvailability(definition,c.letters).status).toBe('partial')
 l.review={status:'approved',reviewer:'TEST ONLY',date:'2026-12-15'};l.contentStatus.instructions='approved';l.instructions={handPosition:null,fingerPosition:null,thumbPosition:null,palmOrientation:null,movement:null,steps:[{en:'TEST ONLY',ar:'للاختبار فقط'}],tips:[]}
 expect(lessonAvailability(definition,c.letters).readyLetters).toBe(1)
})
it('reuses asynchronous repositories, allows DI, independent copies and sanitized load failure',async()=>{
 const repo=new LocalLessonRepository(undefined,new LocalAlphabetRepository());expect(await repo.list('alphabet.english')).toHaveLength(7)
 const list=await repo.list();list[0]!.letterIds.pop();expect((await repo.list())[0]!.letterIds).toHaveLength(4)
 const spy=vi.fn(async()=>{throw new Error('PRIVATE DETAILS')})
 mount('/learn/arabic/lessons',{...createRepositories(),lessons:{list:spy}})
 expect(await screen.findByRole('heading',{name:'Lessons could not be loaded. Please try refreshing.'})).toBeInTheDocument();expect(spy).toHaveBeenCalled();expect(screen.queryByText('PRIVATE DETAILS')).not.toBeInTheDocument()
})
it('offers six visual stages, optional camera practice and no written flashcard fallback',async()=>{
 const repositories=createRepositories(),save=vi.spyOn(repositories.progress,'save');mount('/learn/english/lessons/lesson-7',repositories)
 await screen.findByRole('heading',{name:'Letters Y \u00b7 Z'})
 fireEvent.click(screen.getByRole('button',{name:'2 \u00b7 Remember the Sign'}));expect(await screen.findByText('No suitable hand illustration is available.')).toBeInTheDocument()
 expect(screen.queryByTestId('lesson-flashcard')).toBeNull()
 fireEvent.click(screen.getByRole('button',{name:'4 \u00b7 Practice the Sign'}));fireEvent.click(screen.getByRole('button',{name:'Continue without camera'}));expect(screen.getByRole('heading',{name:'5 \u00b7 Lesson Quiz'})).toBeInTheDocument()
 expect(save).not.toHaveBeenCalled()
})
it.each(['/learn/english/lessons/lesson-99','/learn/unknown/lessons','/learn/arabic/lessons/lesson-1/unknown'])('handles invalid route %s',async route=>{
 mount(route);expect(await screen.findByRole('heading',{name:'This lesson is unavailable.'})).toBeInTheDocument()
})
