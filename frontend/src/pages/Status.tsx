import { CircleCheck, CircleAlert, Server, Cpu, RefreshCw, Clock3 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useHealth, useReady, useModels } from '../features/system-status/queries'
import { PageHeading, Notice } from '../components/ui/Common'
export function Status() {
  const { t, i18n } = useTranslation()
  const health = useHealth(), ready = useReady(), models = useModels()
  const fetching = health.isFetching || ready.isFetching || models.isFetching
  const connected = health.isSuccess && !health.isError
  const loaded = connected && ready.isSuccess && !ready.isError
  return <div className="shell page"><PageHeading eyebrow={t('status.eyebrow')} title={t('status.title')} description={t('status.description')}/>
    <div className="status-toolbar"><div><Clock3 size={17}/><span>{t('status.lastSuccess')}: {health.dataUpdatedAt ? new Date(health.dataUpdatedAt).toLocaleString(i18n.language) : t('status.never')}</span></div><button className="button secondary" disabled={fetching} onClick={() => { void health.refetch(); void ready.refetch(); void models.refetch() }}><RefreshCw size={18} className={fetching ? 'spin' : ''}/>{t(fetching ? 'status.refreshing' : 'status.refresh')}</button></div>
    <div className="status-grid">{[{ icon:Server, title:'backend', checking:health.isPending, ok:connected, positive:'connected', negative:'unreachable', detail:'/api/v1/health' },{ icon:Cpu, title:'ready', checking:ready.isPending, ok:loaded, positive:'modelReady', negative:'notReady', detail:'/api/v1/ready' }].map(item => <section className="panel status-card" key={item.title}><span className="feature-icon"><item.icon size={24}/></span><h2>{t(`status.${item.title}`)}</h2><p className={`status-value ${item.ok ? 'good' : 'bad'}`}>{item.ok ? <CircleCheck size={22}/> : <CircleAlert size={22}/>} {t(item.checking ? 'status.checking' : item.ok ? `status.${item.positive}` : `status.${item.negative}`)}</p><code dir="ltr">{item.detail}</code></section>)}</div>
    {(health.isError || ready.isError) && <div className="bottom-notice"><Notice kind="warning">{t('status.failed')}</Notice></div>}
    {loaded && ready.data && <p className="device-label">{t('status.device')}: <bdi>{ready.data.device}</bdi></p>}
    {models.isSuccess && !models.isError && <section className="panel status-models"><h2>{t('nav.models')}</h2>{models.data.models.map(model => <div key={model.id}><bdi dir="ltr">{model.id}</bdi><span className={`pill ${loaded && model.ready ? 'positive' : 'muted'}`}>{t(loaded && model.ready ? 'common.readiness' : 'common.unavailable')}</span></div>)}</section>}
    <div className="bottom-notice"><Notice>{t('status.details')}</Notice></div>
  </div>
}
