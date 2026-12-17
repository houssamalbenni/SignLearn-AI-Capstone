import { useState } from 'react'
import { Search, Library } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useClasses } from '../features/system-status/queries'
import { PageHeading, ErrorMessage, Loading, Notice } from '../components/ui/Common'
export function Classes() {
  const { t } = useTranslation()
  const query = useClasses()
  const [search,setSearch] = useState('')
  const term=search.trim().toLowerCase()
  const items = query.data?.classes.filter(item => item.className.toLowerCase().includes(term) || /^\d+$/.test(term)&&item.classId===Number(term)) || []
  return <div className="shell page"><PageHeading eyebrow={t('classes.eyebrow')} title={t('classes.title')} description={t('classes.description')}/>
    <div className="explorer-toolbar"><label className="search-field"><Search size={19}/><span className="sr-only">{t('classes.search')}</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder={t('classes.search')}/></label>{query.isSuccess && <span className="pill muted">{t('classes.count', { count: query.data.classes.length })}</span>}</div>
    {query.isPending ? <Loading/> : query.isError ? <ErrorMessage error={query.error} retry={() => { void query.refetch() }}/> : items.length === 0 ? <div className="empty-state"><Library/><p>{t('classes.empty')}</p></div> : <><p className="helper-text" role="status">{t('classes.of', { shown: items.length, total: query.data.classes.length })}</p><div className="classes-grid">{items.map(item => <article className="class-tile" key={item.classId}><span className="class-id">{t('classes.class')} <bdi dir="ltr">{String(item.classId).padStart(2,'0')}</bdi></span><h2><bdi dir="ltr">{item.className}</bdi></h2></article>)}</div></>}
    <div className="bottom-notice"><Notice>{t('classes.mapping')}</Notice></div>
  </div>
}
