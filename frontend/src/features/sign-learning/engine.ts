import type {Letter} from '../../data/educational'
export const kinds=['identify','find','match','boolean','sequence'] as const
export type Kind=typeof kinds[number]
export type Answer=string|string[]
export interface VisualQuestion {id:string;kind:Kind;signs:string[];target:string|null;options:string[];answer:Answer;scope:string[];provisional:boolean}
export function random(seed:number){let state=seed>>>0;return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}}
export function shuffle<T>(values:T[],rng:()=>number){const copy=[...values];for(let i=copy.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[copy[i],copy[j]]=[copy[j]!,copy[i]!]}return copy}
/** Asset eligibility is supplied by the reference repository, never inferred from a written label. */
export function generateVisual(letters:Letter[],available:Set<string>,type:Kind|'mixed',count:number,seed:number):VisualQuestion[]{
 const pool=letters.filter(l=>available.has(l.id)),rng=random(seed),rows:VisualQuestion[]=[],seen=new Set<string>();if(pool.length<2||new Set(pool.map(l=>l.alphabetId)).size!==1)return []
 const order=shuffle(pool,rng),mixedOrder=shuffle([...kinds],rng)
 for(let i=0;i<Math.min(100,count)*50&&rows.length<Math.min(100,count);i++){
  const letter=order[i%order.length]!,kind=type==='mixed'?mixedOrder[rows.length%mixedOrder.length]!:type,others=shuffle(pool.filter(l=>l.id!==letter.id),rng).slice(0,3),ids=shuffle([letter,...others].map(l=>l.id),rng)
  let signs=[letter.id],target:string|null=null,options=ids,answer:Answer=letter.id
  if(kind==='find'){target=letter.id;signs=[...ids]}
  if(kind==='boolean'){const yes=(i+Math.floor(i/pool.length))%2===0;target=yes?letter.id:others[0]!.id;options=['true','false'];answer=String(yes)}
  if(kind==='match'){signs=shuffle(ids.slice(0,Math.min(3,ids.length)),rng);options=shuffle(signs,rng);answer=[...signs]}
  if(kind==='sequence'){
   const words=(pool[0]!.alphabetId==='alphabet.english'?['CAT','DOG','HI']:['\u064a\u062f','\u0646\u0648\u0631','\u0642\u0644\u0645']).map(word=>[...word].map(c=>pool.find(l=>l.character===c)?.id)).filter((ids):ids is string[]=>ids.every(id=>!!id));signs=words.length&&i%2===0?words[Math.floor(rng()*words.length)]!:shuffle(pool.map(l=>l.id),rng).slice(0,Math.min(3,pool.length));answer=signs.join('|')
   const variants=new Set([answer]);for(let j=0;j<30&&variants.size<Math.min(4,pool.length===2?2:4);j++)variants.add(shuffle(signs,rng).join('|'))
   options=shuffle([...variants],rng)
  }
  const signature=JSON.stringify([kind,signs,target]);if(seen.has(signature))continue
  seen.add(signature);rows.push({id:`visual.${seed}.${rows.length}`,kind,signs,target,options,answer,scope:pool.map(l=>l.id),provisional:true})
 }
 return rows
}
export function matches(q:VisualQuestion,a:Answer|undefined){return a!==undefined&&JSON.stringify(a)===JSON.stringify(q.answer)}
export function answered(q:VisualQuestion,a:Answer|undefined){return typeof a==='string'?q.options.includes(a):Array.isArray(a)&&q.kind==='match'&&a.length===q.signs.length&&a.every(v=>q.options.includes(v))&&new Set(a).size===a.length}
export function score(questions:VisualQuestion[],answers:Record<string,Answer>){const correct=questions.filter(q=>matches(q,answers[q.id])).length;return {correct,total:questions.length,percentage:questions.length?Math.round(correct/questions.length*100):0,unanswered:questions.filter(q=>!answered(q,answers[q.id])).length}}
