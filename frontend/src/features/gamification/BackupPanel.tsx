import {useState} from 'react'
import {Download,Upload} from 'lucide-react'
import {useSignProgress} from '../sign-learning/repository'
import {useRepositories} from '../../data/repositories'
import {useSignText} from '../sign-learning/messages'
import {useTranslation} from 'react-i18next'
import {exportBackup,importBackup} from './backup'
export function BackupPanel(){const {repository}=useSignProgress(),repos=useRepositories(),{s}=useSignText(),{i18n}=useTranslation(),[message,setMessage]=useState('');return <section className="panel backup-panel"><h2>{s('saved')}</h2><button className="button secondary" onClick={()=>{void exportBackup(repository,repos).then(raw=>{const url=URL.createObjectURL(new Blob([raw],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='SignLearn-backup-v2.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}).catch(()=>setMessage(s('storageWarning')))}}><Download size={18}/>{s('export')}</button><label className="backup-upload"><Upload size={18}/>{s('import')}<input type="file" accept=".json,application/json" onChange={async e=>{const file=e.target.files?.[0];if(file)try{if(file.size>8388608)throw Error('Capacity');await importBackup(await file.text(),repository,repos);const p=await repos.preferences.get();await i18n.changeLanguage(p.language);setMessage(s('imported'))}catch(error){setMessage(s(error instanceof Error&&error.message==='Storage unavailable'?'storageWarning':'invalidBackup'))}e.target.value=''}}/></label>{message&&<p role="status">{message}</p>}</section>}
