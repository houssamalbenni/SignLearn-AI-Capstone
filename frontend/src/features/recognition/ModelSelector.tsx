import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRepositories } from '../../data/repositories'
import type { ActiveModelId } from '../../data/repositories'
import { useModels } from '../system-status/queries'
import type {RecognitionAlphabet} from './AlphabetSelector'
export function useModelPreference(mode:'webcam'|'upload',alphabet:RecognitionAlphabet='arabic') {
  const {preferences}=useRepositories(),models=useModels()
  const fallback=(alphabet==='english'?'english-asl-yolov8n':models.data?.defaults?.[mode]||(mode==='webcam'?'arabic-yolov8n':'arabic-yolo11s-main')) as ActiveModelId
  const [model,setModel]=useState<ActiveModelId>(fallback)
  const [loaded,setLoaded]=useState(false)
  useEffect(()=>{
    if(models.isPending)return
    let live=true
    void preferences.get().then(p=>{if(live){const stored=mode==='webcam'?p.webcamModel:p.uploadModel;setModel(alphabet==='english'?fallback:stored?.startsWith('arabic-')?stored:fallback);setLoaded(true)}})
    return()=>{live=false}
  },[preferences,mode,fallback,models.isPending,alphabet])
  const select=(value:ActiveModelId)=>{if(alphabet==='english')return;setModel(value);void preferences.get().then(p=>preferences.save({...p,[mode==='webcam'?'webcamModel':'uploadModel']:value}))}
  return {model:alphabet==='english'?'english-asl-yolov8n' as ActiveModelId:model.startsWith('arabic-')?model:fallback,select,loaded}
}
export function ModelSelector({value,onChange,purpose}:{value:ActiveModelId;onChange:(value:ActiveModelId)=>void;purpose:'webcam'|'upload'}) {
  const {t}=useTranslation(),models=useModels()
  const english=value==='english-asl-yolov8n'
  const defaultId=english?value:models.data?.defaults?.[purpose]||(purpose==='webcam'?'arabic-yolov8n':'arabic-yolo11s-main')
  const ids:ActiveModelId[]=english?['english-asl-yolov8n']:['arabic-yolov8n','arabic-yolo11s-main']
  if(!english&&(value==='arabic-original-yolo11s'||models.data?.models.some(m=>m.id==='arabic-original-yolo11s'&&m.enabled)))ids.push('arabic-original-yolo11s')
  ids.sort((a,b)=>Number(b===defaultId)-Number(a===defaultId))
  return <label className="model-selector">{t('modelSelection.label')}<select aria-label={t('modelSelection.label')} value={value} onChange={e=>onChange(e.target.value as ActiveModelId)}>
    {ids.map(id=><option key={id} value={id} disabled={models.data?.models.find(m=>m.id===id)?.enabled===false}>{t(id==='english-asl-yolov8n'?'recognitionAlphabet.englishModel':id==='arabic-yolov8n'?'modelSelection.performance':id==='arabic-yolo11s-main'?'modelSelection.standard':'modelSelection.backup')}{id===defaultId?' '+t('modelSelection.default'):''}</option>)}
  </select></label>
}
