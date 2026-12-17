import {validData} from '../../data/repositories'
import type {Repositories} from '../../data/repositories'
import {validLearning} from '../progress/contracts'
import type {LearningData} from '../progress/contracts'
import {mergeLearning,validateReferences} from '../progress/service'
import type {SignRepository,SignData} from '../sign-learning/repository'
import {migrateSignData} from '../sign-learning/repository'
export async function exportBackup(sign:SignRepository,repos:Repositories){return JSON.stringify({kind:'SignLearn',version:2,signLearning:await sign.load(),guest:{preferences:await repos.preferences.get(),progress:await repos.progress.list(),results:await repos.progress.results(),learning:await repos.progress.learning()}},null,2)}
export async function importBackup(raw:string,sign:SignRepository,repos:Repositories){
 if(raw.length>8388608)throw Error('Backup too large')
 const value:unknown=JSON.parse(raw)
 if(!value||typeof value!=='object')throw Error('Invalid backup')
 const incoming=value as Record<string,unknown>
 if(incoming.kind!=='SignLearn'){await sign.import(raw);return}
 if(incoming.version!==2||Object.keys(incoming).some(k=>!['kind','version','signLearning','guest'].includes(k))||!validData(incoming.guest))throw Error('Invalid backup')
 const visual=migrateSignData(incoming.signLearning),guest=incoming.guest
 if(!validLearning(guest.learning))throw Error('Invalid history')
 await validateReferences(guest.learning,repos.alphabets,repos.lessons)
 const old=await repos.progress.learning(),history=guest.learning as LearningData
 if(old.draft&&history.draft&&JSON.stringify(old.draft)!==JSON.stringify(history.draft))throw Error('Two legacy drafts must be retained in separate backups')
 for(const key of ['activities','attempts'] as const)for(const row of history[key]){const existing=old[key].find(a=>a.id===row.id);if(existing&&JSON.stringify(existing)!==JSON.stringify(row))throw Error('Conflicting legacy record')}
 const knownProgress=new Map((await repos.progress.list()).map(v=>[v.id,v])),knownResults=new Map((await repos.progress.results()).map(v=>[v.id,v]))
 for(const row of guest.progress){const existing=knownProgress.get(row.id);if(existing&&JSON.stringify(existing)!==JSON.stringify(row))throw Error('Conflicting progress record')}
 for(const row of guest.results){const existing=knownResults.get(row.id);if(existing&&JSON.stringify(existing)!==JSON.stringify(row))throw Error('Conflicting result record')}
 // All writes merge. Interrupted multi-key imports are retryable; never reset or delete history.
 await sign.import(JSON.stringify(visual))
 if(sign.warning())throw Error('Storage unavailable')
 const written=await repos.progress.updateLearning(data=>Object.assign(data,mergeLearning(data,history)));if(written.persistence!=='local')throw Error('Storage unavailable')
 for(const row of guest.progress)if(!knownProgress.has(row.id))await repos.progress.save(row)
 for(const row of guest.results)if(!knownResults.has(row.id))await repos.progress.saveResult(row)
 const preferences=await repos.preferences.save(guest.preferences);if(preferences.persistence!=='local')throw Error('Storage unavailable')
}
export type BackupVisual=SignData
