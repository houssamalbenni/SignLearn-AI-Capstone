import type {SignData} from '../sign-learning/repository'
import {matches,answered} from '../sign-learning/engine'
export const rewardRules={explore:5,lesson:20,answer:5,quiz:10,review:10,practice:10} as const
export const levelThresholds=[0,100,300,600,1000] as const
export const dailyGoals=[10,20,30,50,100] as const
export type RewardKind=keyof typeof rewardRules
export interface Reward {id:string;kind:RewardKind;xp:number;date:string}
export interface GameData {version:1;since:string;events:Reward[];practice:Record<string,{date:string;durationMs:number}>;settings:{theme:'light'|'dark'|'system';sound:boolean;dailyGoal:number}}
export const emptyGame=():GameData=>({version:1,since:new Date().toISOString(),events:[],practice:{},settings:{theme:'system',sound:false,dailyGoal:30}})
export const localDate=(date=new Date())=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
const serial=(day:string)=>{const [y,m,d]=day.split('-').map(Number);return Date.UTC(y!,m!-1,d!)/86400000}
export function validDay(v:unknown):v is string{return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v}
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).every(k=>keys.includes(k))
export function validGame(v:unknown):v is GameData{
 if(!object(v)||!exact(v,['version','since','events','practice','settings'])||v.version!==1||typeof v.since!=='string'||!Number.isFinite(Date.parse(v.since))||!Array.isArray(v.events)||v.events.length>100000||!object(v.practice)||Object.keys(v.practice).length>10000||!object(v.settings)||!exact(v.settings,['theme','sound','dailyGoal'])||!['light','dark','system'].includes(String(v.settings.theme))||typeof v.settings.sound!=='boolean'||!dailyGoals.includes(v.settings.dailyGoal as 30))return false
 const ids=new Set<string>();for(const e of v.events){if(!object(e)||!exact(e,['id','kind','xp','date'])||typeof e.id!=='string'||e.id.length>260||typeof e.kind!=='string'||!Object.hasOwn(rewardRules,e.kind)||!e.id.startsWith(e.kind+':')||e.xp!==rewardRules[e.kind as RewardKind]||!validDay(e.date)||ids.has(e.id))return false;ids.add(e.id)}
 return Object.entries(v.practice).every(([id,p])=>/^[a-zA-Z0-9-]{1,80}$/.test(id)&&object(p)&&exact(p,['date','durationMs'])&&validDay(p.date)&&typeof p.durationMs==='number'&&Number.isFinite(p.durationMs)&&p.durationMs>=30000&&p.durationMs<=86400000)
}
/** Called only inside the repository write lock, from actual state transitions. */
export function awardTransitions(before:SignData,next:SignData,date=localDate()){
 const ids=new Set(next.game.events.map(e=>e.id)),add=(kind:RewardKind,key:string)=>{const id=kind+':'+key;if(!ids.has(id)){next.game.events.push({id,kind,xp:rewardRules[kind],date});ids.add(id)}}
 for(const id of next.explored)if(!before.explored.includes(id))add('explore',id)
 for(const id of next.completedLessons)if(!before.completedLessons.includes(id))add('lesson',id)
 for(const id of before.difficult)if(!next.difficult.includes(id)&&next.remembered.includes(id))add('review',date+':'+id)
 for(const a of next.attempts){const old=before.attempts.find(p=>p.id===a.id);if(!old)continue;const finishing=!old.finishedAt&&!!a.finishedAt
  for(const q of a.questions)if(matches(q,a.answers[q.id])&&(finishing||a.locked.includes(q.id)&&!old.locked.includes(q.id)))add('answer',a.id+':'+q.id)
  if(finishing&&a.questions.every(q=>answered(q,a.answers[q.id])))add('quiz',a.id)
 }
 for(const [id,p] of Object.entries(next.game.practice))if(!before.game.practice[id]&&p.durationMs>=30000)add('practice',id)
}
export function gameStats(game:GameData,today=localDate()){
 const daily=new Map<string,number>();for(const e of game.events)daily.set(e.date,(daily.get(e.date)??0)+e.xp)
 const days=[...daily.keys()].sort(),xp=game.events.reduce((n,e)=>n+e.xp,0);let longest=0,run=0,last:number|undefined
 for(const day of days){const n=serial(day);run=last===n-1?run+1:1;longest=Math.max(longest,run);last=n}
 let streak=0,n=serial(today);if(!daily.has(today))n--;for(;days.some(d=>serial(d)===n);n--)streak++
 const week=Array.from({length:7},(_,i)=>{const at=new Date((serial(today)-6+i)*86400000),date=at.toISOString().slice(0,10);return {date,xp:daily.get(date)??0}})
 let level=0;while(level<levelThresholds.length-1&&xp>=levelThresholds[level+1]!)level++
 return {xp,daily,week,streak,longest,level,next:levelThresholds[level+1]??null,todayXp:daily.get(today)??0,levelProgress:level===4?100:Math.min(100,(xp-levelThresholds[level]!)/(levelThresholds[level+1]!-levelThresholds[level]!)*100)}
}
export const achievementIds=['firstSign','firstLesson','firstQuiz','firstCamera','sevenDays','arabicExplorer','englishExplorer','xp100','xp500','xp1000','perfectQuiz'] as const
export type AchievementId=typeof achievementIds[number]
export function achievements(data:SignData,today=localDate()):AchievementId[]{const stats=gameStats(data.game,today);return achievementIds.filter(id=>({firstSign:!!data.explored.length,firstLesson:!!data.completedLessons.length,firstQuiz:data.attempts.some(a=>!!a.finishedAt&&a.questions.every(q=>answered(q,a.answers[q.id]))),firstCamera:data.game.events.some(e=>e.kind==='practice'),sevenDays:stats.longest>=7,arabicExplorer:data.explored.filter(s=>s.startsWith('letter.arabic.')).length===28,englishExplorer:data.explored.filter(s=>s.startsWith('letter.english.')).length===26,xp100:stats.xp>=100,xp500:stats.xp>=500,xp1000:stats.xp>=1000,perfectQuiz:data.attempts.some(a=>!!a.finishedAt&&a.questions.every(q=>matches(q,a.answers[q.id])))}[id]))}
