import { CircleCheck, CircleMinus, Layers3 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useModels } from '../features/system-status/queries'
import { ErrorMessage, Loading, Notice, PageHeading } from '../components/ui/Common'
export function Models() {
  const { t } = useTranslation()
  const query = useModels()
  return <div className="shell page"><PageHeading eyebrow={t('models.eyebrow')} title={t('models.title')} description={t('models.description')}/>
    {query.isPending ? <Loading/> : query.isError ? <ErrorMessage error={query.error} retry={() => { void query.refetch() }}/> : query.data.models.length === 0 ? <p>{t('models.none')}</p> : query.data.models.map(model => <article key={model.id} className="panel model-card"><div className="model-card-heading"><span className="feature-icon"><Layers3 size={24}/></span><div><h2><bdi dir="ltr">{model.id}</bdi></h2><p>{t('models.adapter')}: <bdi>{model.adapter}</bdi></p></div><span className={`pill ${model.ready ? 'positive' : 'muted'}`}>{t(model.enabled===false?'modelSelection.inactive':model.ready ? 'common.readiness' : 'common.unavailable')}</span></div><dl className="model-facts"><div><dt>{t('models.languages')}</dt><dd><bdi dir="ltr">{model.languages.join(', ')}</bdi></dd></div><div><dt>{t('models.modality')}</dt><dd><bdi>{model.inputModality}</bdi></dd></div><div><dt>{t('models.classCount')}</dt><dd>{model.classCount}</dd></div></dl><h3>{t('models.capabilities')}</h3><div className="capability-grid">{Object.entries(model.capabilities).map(([key,available]) => <div key={key}>{available ? <CircleCheck size={20}/> : <CircleMinus size={20}/>}<span>{t(`models.${key}`)}</span><span className={`pill ${available ? 'positive' : 'muted'}`}>{t(available ? 'models.yes' : 'models.no')}</span></div>)}</div><div className="checkpoint"><span>{t('models.version')}</span><code dir="ltr">{model.modelVersion}</code></div></article>)}
    <div className="bottom-notice"><Notice>{t('models.limitation')}</Notice></div>
  </div>
}
