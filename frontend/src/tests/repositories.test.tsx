import { beforeEach, expect, it } from 'vitest'
import { render,screen } from '@testing-library/react'
import { GuestStorage,createRepositories,storageKey,validateCatalog,RepositoryProvider,useRepositories,LocalLessonRepository } from '../data/repositories'
import type { Progress } from '../data/repositories'
const record:Progress={id:'progress.letter-a',contentId:'letter.a',completed:true,updatedAt:'2026-12-14T12:00:00Z'}
beforeEach(()=>localStorage.clear())
it('keeps separate approved upload and camera preferences through v1 migration and refresh',async()=>{
 localStorage.setItem(storageKey,JSON.stringify({version:1,profileId:'guest',data:{preferences:{language:'ar',reducedMotion:false},progress:[record],results:[]}}))
 const r=createRepositories(new GuestStorage()),preferences=await r.preferences.get()
 await r.preferences.save({...preferences,webcamModel:'arabic-yolov8n',uploadModel:'arabic-yolo11s-main'})
 const fresh=createRepositories(new GuestStorage())
 expect(await fresh.preferences.get()).toEqual({...preferences,webcamModel:'arabic-yolov8n',uploadModel:'arabic-yolo11s-main'})
 expect(await fresh.progress.list()).toEqual([record])
 expect(JSON.parse(localStorage.getItem(storageKey)!).version).toBe(3)
 await expect(r.preferences.save({...preferences,webcamModel:'arbitrary-path'} as never)).rejects.toThrow()
})
it('exposes the approved written alphabets with configurable lessons and future quizzes empty',async()=>{const r=createRepositories(new GuestStorage());expect(await r.alphabets.list()).toHaveLength(2);expect(await r.alphabets.letters('alphabet.arabic')).toHaveLength(28);expect(await r.alphabets.letters('alphabet.english')).toHaveLength(26);expect(await r.lessons.list()).toHaveLength(14);expect(await r.quizzes.list()).toHaveLength(16)})
it('validates stable IDs, local asset paths, duplicate IDs and references',()=>{
 const good={alphabets:[{id:'alphabet.ar',language:'ar',title:'Test only',asset:'/content/test.png'}],lessons:[{id:'lesson.test',alphabetId:'alphabet.ar',title:'Fixture only',asset:'/content/test.mp4'}],quizzes:[{id:'quiz.test',lessonId:'lesson.test',title:'Fixture only'}]}
 expect(validateCatalog(good).lessons).toHaveLength(1)
 expect(()=>validateCatalog({...good,alphabets:[...good.alphabets,...good.alphabets]})).toThrow()
 expect(()=>validateCatalog({...good,alphabets:[]})).toThrow()
 expect(()=>validateCatalog({...good,alphabets:[{...good.alphabets[0],asset:'https://other/test.png'}]})).toThrow()
 expect(()=>validateCatalog({alphabets:'bad',lessons:[],quizzes:[]})).toThrow()
})
it('returns independent content copies',async()=>{const r=new LocalLessonRepository();const a=await r.list();a[0]!.title.en='test mutation';expect((await r.list())[0]!.title.en).not.toBe('test mutation')})
it('persists preferences across repository recreation',async()=>{await createRepositories().preferences.save({language:'ar',reducedMotion:true});expect(await createRepositories(new GuestStorage()).preferences.get()).toEqual({language:'ar',reducedMotion:true})})
it('upserts progress and stores quiz attempts separately across reload',async()=>{const r=createRepositories();await r.progress.save(record);await r.progress.save({...record,completed:false});await r.progress.saveResult({id:'attempt.one',quizId:'quiz.test',score:1,total:2,updatedAt:record.updatedAt});const fresh=createRepositories(new GuestStorage());expect(await fresh.progress.list()).toEqual([{...record,completed:false}]);expect(await fresh.progress.results()).toHaveLength(1)})
it('rejects unknown private fields, malformed progress and invalid scores',async()=>{const r=createRepositories();await expect(r.progress.save({...record,password:'forbidden'} as Progress)).rejects.toThrow();await expect(r.progress.save({...record,id:'../bad'})).rejects.toThrow();await expect(r.progress.saveResult({id:'attempt.a',quizId:'quiz.a',score:4,total:2,updatedAt:record.updatedAt})).rejects.toThrow();expect(localStorage.getItem(storageKey)).toBeNull()})
it('recovers corrupted JSON in memory without throwing',async()=>{localStorage.setItem(storageKey,'{bad');const store=new GuestStorage();const r=createRepositories(store);expect(await r.progress.list()).toEqual([]);expect(store.issues).toContain('corrupted');await r.progress.save(record);expect(await r.progress.list()).toEqual([record])})
it('rejects corrupted payload shape',()=>{localStorage.setItem(storageKey,JSON.stringify({version:1,profileId:'guest',data:{progress:'bad'}}));const store=new GuestStorage();expect(store.read().progress).toEqual([]);expect(store.issues).toContain('corrupted')})
it('preserves newer-version bytes and uses session memory',async()=>{const raw=JSON.stringify({version:99,data:{future:true}});localStorage.setItem(storageKey,raw);const store=new GuestStorage();const r=createRepositories(store);await r.progress.save(record);expect(localStorage.getItem(storageKey)).toBe(raw);expect(store.issues).toContain('future_version')})
it('migrates a valid version zero payload on the next explicit write',async()=>{localStorage.setItem(storageKey,JSON.stringify({version:0,data:{preferences:{language:'ar',reducedMotion:false},progress:[record],results:[]}}));const r=createRepositories(new GuestStorage());expect(await r.progress.list()).toEqual([record]);await r.preferences.save({language:'en',reducedMotion:false});expect(JSON.parse(localStorage.getItem(storageKey)!).version).toBe(3)})
it('retains changes in session memory if storage is denied',async()=>{const store=new GuestStorage(()=>{throw new DOMException('Denied','SecurityError')});const r=createRepositories(store);await r.progress.save(record);expect(await r.progress.list()).toEqual([record]);expect(store.issues).toContain('unavailable')})
it('retains quota-failed changes even when old persisted bytes exist',async()=>{const backing={...localStorage,getItem:()=>JSON.stringify({version:1,profileId:'guest',data:{preferences:{language:'en',reducedMotion:false},progress:[],results:[]}}),setItem:()=>{throw new DOMException('Full','QuotaExceededError')}} as Storage;const store=new GuestStorage(()=>backing);const r=createRepositories(store);await r.progress.save(record);expect(await r.progress.list()).toEqual([record]);expect(store.issues).toContain('quota')})
it('replaces repositories through React dependency injection',()=>{function Probe(){return <span>{useRepositories().lessons===replacement?'injected':'wrong'}</span>}const replacement={list:async()=>[]};render(<RepositoryProvider repositories={{...createRepositories(),lessons:replacement}}><Probe/></RepositoryProvider>);expect(screen.getByText('injected')).toBeInTheDocument()})
it('keeps canonical repository language after reload despite an older legacy preference',async()=>{localStorage.setItem('signlearn.language','en');await createRepositories(new GuestStorage()).preferences.save({language:'ar',reducedMotion:false});expect(new GuestStorage().language()).toBe('ar')})
it('preserves corrupt original bytes after memory-only recovery writes',async()=>{localStorage.setItem(storageKey,'{broken');const r=createRepositories(new GuestStorage());await r.progress.save(record);expect(await r.progress.list()).toEqual([record]);expect(localStorage.getItem(storageKey)).toBe('{broken')})
it('reports whether an update was persisted or kept only for this session',async()=>{expect((await createRepositories(new GuestStorage()).progress.save(record)).persistence).toBe('local');const denied=new GuestStorage(()=>{throw new DOMException('Denied','SecurityError')});expect(await createRepositories(denied).progress.save(record)).toEqual({persistence:'session',issues:['unavailable']})})
