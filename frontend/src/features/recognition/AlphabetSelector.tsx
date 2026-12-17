import {useTranslation} from 'react-i18next'
export type RecognitionAlphabet='arabic'|'english'
export function AlphabetSelector({value,onChange}:{value:RecognitionAlphabet;onChange:(alphabet:RecognitionAlphabet)=>void}){
 const {t}=useTranslation()
 return <label className="recognition-alphabet-selector">{t('recognitionAlphabet.label')}<select aria-label={t('recognitionAlphabet.label')} value={value} onChange={e=>onChange(e.target.value as RecognitionAlphabet)}><option value="arabic">{t('recognitionAlphabet.arabic')}</option><option value="english">{t('recognitionAlphabet.english')}</option></select></label>
}
