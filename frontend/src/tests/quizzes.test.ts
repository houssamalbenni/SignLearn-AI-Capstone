import {expect,it} from 'vitest'
import {mkdirSync,writeFileSync} from 'node:fs'
import path from 'node:path'
import {LocalAlphabetRepository,LocalLessonRepository,LocalQuizRepository} from '../data/repositories'
import {generateQuestions,correctAnswer,outcome,validAnswer,completeAnswer,scoreQuestions,normalizeChoice,futureContentReady,compatibleTypes,writtenTypes,quizName} from '../features/quizzes/engine'
import type {Question,Answer,QuizConfig} from '../features/quizzes/engine'
import {QuizSessions} from '../features/quizzes/session'
import i18n from '../app/i18n'
const alphabet=new LocalAlphabetRepository(),lessons=new LocalLessonRepository(undefined,alphabet),repo=new LocalQuizRepository(alphabet,lessons)
const definitions=await repo.list(),allLetters=(await Promise.all((await alphabet.list()).map(a=>alphabet.letters(a.id)))).flat()
const config=(quizId=definitions[0]!.id):QuizConfig=>({quizId,type:'mixed',count:5,mode:'practice',seed:1234,optionCount:4})
function verify(q:Question,letters:typeof allLetters){
 const ids=letters.map(l=>l.id),answer=correctAnswer(q)
 expect(q.letterIds.every(id=>ids.includes(id))).toBe(true);expect(validAnswer(q,answer)).toBe(true);expect(completeAnswer(q,answer)).toBe(true);expect(outcome(q,answer)).toBe('correct');expect(outcome(q,null)).toBe('unanswered')
 if('optionIds'in q){
  expect(new Set(q.optionIds).size).toBe(q.optionIds.length);expect(q.optionIds.filter(id=>outcome(q,{kind:'choice',id})==='correct')).toHaveLength(1)
  for(const locale of ['ar','en'] as const){const options=q.optionIds.map(id=>{const l=letters.find(l=>l.id===id)!;return normalizeChoice(q.kind==='character-name'?quizName(l,locale):q.kind==='case'?l.lowercase!:l.character)});expect(new Set(options).size).toBe(options.length)}
  if(q.kind==='missing'){const orders=q.sequenceIds.map(id=>letters.find(l=>l.id===id)!.order);expect(orders.every((v,i)=>i===0||v===orders[i-1]!+1)).toBe(true);expect(q.sequenceIds).toContain(q.targetId)}
 }else if(q.kind==='ordering'){
  expect(q.shuffledIds).not.toEqual(q.orderedIds);expect(new Set(q.shuffledIds)).toEqual(new Set(q.orderedIds));expect(outcome(q,{kind:'ordering',ids:[...q.orderedIds].reverse()})).toBe('incorrect');expect(completeAnswer(q,{kind:'ordering',ids:[]})).toBe(false)
 }else{expect(new Set(q.leftIds)).toEqual(new Set(q.rightIds));const wrong={...answer} as Extract<Answer,{kind:'matching'}>;wrong.pairs=Object.fromEntries(q.leftIds.map((id,i)=>[id,q.leftIds[(i+1)%q.leftIds.length]!]));expect(outcome(q,wrong)).toBe('incorrect')}
}
it('validates generated questions across 54 letters, all 14 lessons, every compatible type and 10 seeds',()=>{
 let total=0;const rows:unknown[]=[]
 for(const definition of definitions){const letters=definition.letterIds.map(id=>allLetters.find(l=>l.id===id)!);expect(letters.length).toBeGreaterThanOrEqual(2)
  for(const type of definition.types)for(const seed of [0,1,2,7,19,42,99,1234,65535,4294967295]){
   const questions=generateQuestions(letters,{...config(definition.id),type,seed,count:'all'});expect(questions.length).toBeGreaterThan(0);expect(new Set(questions.map(q=>q.id)).size).toBe(questions.length);questions.forEach(q=>verify(q,letters));total+=questions.length;rows.push({quizId:definition.id,type,seed,questions:questions.length})
  }
 }
 const folder=path.resolve(process.env.QUIZ_VALIDATION_DIR??'../.runtime/test-evidence/quiz');mkdirSync(folder,{recursive:true});writeFileSync(path.join(folder,'generated-question-validation.json'),JSON.stringify({definitions:definitions.length,lessons:definitions.filter(d=>d.lessonId).length,arabicLetters:28,englishLetters:26,seeds:10,configurations:rows.length,questionsValidated:total,rows},null,2));expect(total).toBeGreaterThanOrEqual(10000)
})
it('reuses the existing async repository, canonical IDs and independent returned records',async()=>{
 expect(definitions).toHaveLength(16);expect(definitions.filter(d=>d.lessonId)).toHaveLength(14);const copy=await repo.list();copy[0]!.letterIds.pop();expect((await repo.list())[0]!.letterIds).toHaveLength(28)
})
it.each(writtenTypes)('produces seeded stable %s question and answer order',type=>{
 const letters=allLetters.filter(l=>l.alphabetId==='alphabet.english'),c={...config(),type,count:'all' as const}
 expect(generateQuestions(letters,c)).toEqual(generateQuestions(letters,c));expect(generateQuestions(letters,{...c,seed:5})).not.toEqual(generateQuestions(letters,c))
})
it('handles empty pools, ambiguous normalized names, unsupported case, short Y/Z and clamped counts',()=>{
 expect(generateQuestions([],config())).toEqual([]);const arabic=allLetters.filter(l=>l.alphabetId==='alphabet.arabic');expect(generateQuestions(arabic,{...config(),type:'case'})).toEqual([])
 const yz=allLetters.filter(l=>['letter.english.y','letter.english.z'].includes(l.id));for(const type of compatibleTypes(yz)){const q=generateQuestions(yz,{...config(),type,count:15});expect(q.length).toBeLessThanOrEqual(10);q.forEach(q=>verify(q,yz))}
 const duplicate=structuredClone(yz);duplicate[1]!.name.en=duplicate[0]!.name.en;expect(compatibleTypes(duplicate)).not.toContain('character-name');expect(compatibleTypes(duplicate)).not.toContain('matching')
 expect(normalizeChoice('بَــ')).toBe(normalizeChoice('ب'));expect(()=>generateQuestions(yz,{...config(),optionCount:1})).toThrow()
})
it('balances mixed prefixes and randomizes correct answer positions across seeds',()=>{
 const letters=allLetters.filter(l=>l.alphabetId==='alphabet.english'),positions=new Set<number>()
 for(let seed=0;seed<20;seed++){const qs=generateQuestions(letters,{...config(),seed,count:6});expect(new Set(qs.map(q=>q.kind)).size).toBe(6);for(const q of generateQuestions(letters,{...config(),type:'character-name',seed,count:5}))if('optionIds'in q)positions.add(q.optionIds.indexOf(q.targetId))}
 expect(positions.size).toBe(4)
})
it('scores perfect, zero, unanswered, partial and empty attempts with full-question pair/order scoring',()=>{
 const letters=allLetters.filter(l=>l.alphabetId==='alphabet.english'),c=config(),qs=generateQuestions(letters,{...c,count:'all'}),answers=Object.fromEntries(qs.map(q=>[q.id,correctAnswer(q)])),meta={attemptId:'test',config:c,startedAt:100,submittedAt:3100}
 const perfect=scoreQuestions(qs,answers,meta);expect(perfect.percentage).toBe(100);expect(perfect.correct).toBe(qs.length);expect(perfect.durationMs).toBe(3000)
 const empty=scoreQuestions(qs,{},meta);expect(empty.percentage).toBe(0);expect(empty.unanswered).toBe(qs.length);expect(scoreQuestions([],{},meta).percentage).toBe(0)
 const q=qs.find(q=>'optionIds'in q)!;if('optionIds'in q){const wrong={kind:'choice' as const,id:q.optionIds.find(id=>id!==q.targetId)!};const result=scoreQuestions([q],{[q.id]:wrong},meta);expect(result.incorrect).toBe(1);expect(result.percentage).toBe(0);expect(result.perLetter[q.targetId]!.incorrect).toBe(1)}
 const matching=qs.find(q=>q.kind==='matching')!;expect(outcome(matching,{kind:'matching',pairs:{}})).toBe('unanswered');expect(validAnswer(matching,{kind:'matching',pairs:{foreign:'fake'}})).toBe(false)
})
it('locks first practice submission, makes final submit idempotent and keeps retry separate',()=>{
 const store=new QuizSessions(),d=definitions[0]!,letters=d.letterIds.map(id=>allLetters.find(l=>l.id===id)!),id=store.start(d,letters,{...config(),type:'character-name',count:5})
 store.move(id,1);expect(store.get(id)!.index).toBe(0)
 for(let i=0;i<5;i++){
  const s=store.get(id)!,q=s.questions[i]!;if('optionIds'in q){const answer={kind:'choice' as const,id:i===0?q.optionIds.find(x=>x!==q.targetId)!:q.targetId};store.answer(id,answer);store.lock(id);store.lock(id);store.answer(id,correctAnswer(q));expect(store.get(id)!.answers[q.id]).toEqual(answer)}
  if(i<4)store.move(id,i+1)
 }
 store.review(id);const result=store.submit(id)!;expect(result.correct).toBe(4);expect(result.percentage).toBe(80);expect(store.submit(id)).toEqual(result)
 const retry=store.retry(id,true)!;expect(retry).not.toBe(id);expect(store.get(retry)!.questions).toHaveLength(1);expect(store.get(retry)!.parentAttemptId).toBe(id);expect(store.get(id)!.result).toEqual(result)
 const fresh=store.get(id)!;fresh.questions.pop();expect(store.get(id)!.questions).toHaveLength(5)
})
it('supports test edits, skipped questions, final confirmation and no changes after submission',()=>{
 const store=new QuizSessions(),d=definitions[0]!,letters=d.letterIds.map(id=>allLetters.find(l=>l.id===id)!),id=store.start(d,letters,{...config(),type:'name-character',mode:'test'}),first=store.get(id)!.questions[0]!
 store.move(id,1);store.move(id,0);store.answer(id,correctAnswer(first));store.review(id);expect(store.submit(id)).toBeNull();const r=store.submit(id,true)!;expect(r.correct).toBe(1);expect(r.unanswered).toBe(4);expect(r.percentage).toBe(20);store.move(id,1);store.answer(id,correctAnswer(first));expect(store.get(id)!.result).toEqual(r)
})
it('preserves identity, answer order and scores when interface language changes',async()=>{
 const store=new QuizSessions(),d=definitions[0]!,letters=d.letterIds.map(id=>allLetters.find(l=>l.id===id)!),id=store.start(d,letters,config()),before=store.get(id)!
 await i18n.changeLanguage('ar');expect(store.get(id)).toEqual(before);await i18n.changeLanguage('en');expect(store.get(id)).toEqual(before)
})
it('keeps every sign exercise unavailable on real content and checks isolated future media gates',()=>{
 for(const type of ['sign-image-letter','letter-sign-image','video-letter','sign-matching','webcam'] as const)expect(futureContentReady(type,allLetters)).toBe(false)
 const l=structuredClone(allLetters[0]!);l.movement='static';l.review={status:'approved',reviewer:'TEST ONLY',date:'2026-12-15'};l.contentStatus.instructions='approved';l.instructions={handPosition:null,fingerPosition:null,thumbPosition:null,palmOrientation:null,movement:null,steps:[],tips:[]};l.contentStatus.image='approved';l.image={src:'/assets/educational/arabic/images/test.png',alt:{en:'TEST',ar:'TEST'},sourceUrl:'https://example.org/test',attribution:{en:'TEST',ar:'TEST'},licenseStatus:'public-domain',review:{...l.review},transcript:null}
 expect(futureContentReady('sign-image-letter',[l])).toBe(true);expect(futureContentReady('video-letter',[l])).toBe(false);l.movement='motion';expect(futureContentReady('sign-image-letter',[l])).toBe(false);expect(futureContentReady('webcam',[l],true)).toBe(false)
})
it('deduplicates repeated Start and rejects scope/config substitution',()=>{
 const store=new QuizSessions(),d=definitions[0]!,letters=d.letterIds.map(id=>allLetters.find(l=>l.id===id)!),id=store.start(d,letters,config())
 expect(store.start(d,letters,config())).toBe(id);store.discard(id)
 expect(()=>store.start(d,letters,{...config(),quizId:'foreign'})).toThrow('Invalid quiz scope');expect(()=>store.start(d,letters.slice(1),config())).toThrow('Invalid quiz scope')
})
it('does not offer a mistake retry for a perfect result and leaves scoring unchanged on rejected answer shapes',()=>{
 const store=new QuizSessions(),d=definitions[0]!,letters=d.letterIds.map(id=>allLetters.find(l=>l.id===id)!),id=store.start(d,letters,{...config(),type:'ordering',count:1}),q=store.get(id)!.questions[0]!
 store.answer(id,{kind:'ordering',ids:['foreign']});expect(store.get(id)!.answers).toEqual({});store.answer(id,correctAnswer(q));store.lock(id);store.review(id);const result=store.submit(id)!
 expect(result.percentage).toBe(100);expect(result.perLetter).toEqual({});expect(store.retry(id,true)).toBeNull();expect(store.submit(id)).toEqual(result)
})
