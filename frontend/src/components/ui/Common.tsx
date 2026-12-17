import type { ReactNode } from 'react'
import { AlertCircle, Info, LoaderCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../../services/client'
export function Notice({ children, kind = 'info' }: { children: ReactNode; kind?: 'info' | 'warning' }) {
  return <div className={`notice ${kind}`}><Info size={19} aria-hidden="true"/><div>{children}</div></div>
}
export function Loading() { const { t } = useTranslation(); return <div className="loading" role="status"><LoaderCircle className="spin" size={22}/>{t('common.loading')}</div> }
export function ErrorMessage({ error, retry }: { error: unknown; retry?: () => void }) {
  const { t, i18n } = useTranslation()
  const problem = error instanceof ApiError ? error : new ApiError('backend_unavailable')
  const key = i18n.exists(`errors.${problem.code}`) ? problem.code : i18n.exists(`errors.${problem.status}`) ? String(problem.status) : 'default'
  return <div className="error-box" role="alert"><AlertCircle size={21} aria-hidden="true"/><div><strong>{t('common.error')}</strong><p>{t(`errors.${key}`)}</p>{retry && <button className="button secondary small" onClick={retry}>{t('common.retry')}</button>}</div></div>
}
export function PageHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <header className="page-heading"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></header>
}
