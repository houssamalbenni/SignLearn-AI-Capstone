import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Languages, Menu, Hand, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {ThemeControl} from '../../features/gamification/components'
export function Layout() {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  useEffect(() => { window.scrollTo(0,0) }, [location.pathname])
  const links = [['/','home'],['/learn','learn'],['/practice','practice'],['/quizzes','quizzes'],['/dashboard','dashboard'],['/recognition','lab']]
  return <>
    <a className="skip-link" href="#main">{t('skip')}</a>
    <header className="site-header"><div className="shell header-inner">
      <NavLink className="brand" to="/" onClick={() => setOpen(false)} aria-label="SignLearn"><span className="brand-mark"><Hand size={23}/></span><span>Sign<span className="brand-accent">Learn</span></span></NavLink>
      <nav className={`main-nav ${open ? 'open' : ''}`} aria-label={t('menu')}>
        {links.map(([path,key]) => <NavLink key={path} to={path!} end={path === '/'} onClick={() => setOpen(false)}>{t(`nav.${key}`)}</NavLink>)}
      </nav>
      <div className="header-actions"><ThemeControl/><button className="language-switch" onClick={() => { void i18n.changeLanguage(i18n.language === 'ar' ? 'en' : 'ar') }} aria-label={`${t('interfaceLanguage')}: ${i18n.language === 'ar' ? 'English' : 'العربية'}`}><Languages size={17}/><span lang={i18n.language === 'ar' ? 'en' : 'ar'}>{i18n.language === 'ar' ? 'English' : 'العربية'}</span></button><button className="menu-button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t('menu')}>{open ? <X/> : <Menu/>}</button></div>
    </div></header>
    <main id="main" tabIndex={-1}><Outlet/></main>
    <footer className="site-footer"><nav className="shell technical-links" aria-label={t('technical')}><strong>{t('technical')}</strong>{[['/models','models'],['/classes','classes'],['/status','status']].map(([path,key])=><NavLink key={path} to={path!}>{t(`nav.${key}`)}</NavLink>)}</nav><div className="shell footer-inner"><div><NavLink to="/" className="brand footer-brand"><span className="brand-mark"><Hand size={20}/></span>SignLearn</NavLink><p>{t('footerNote')}</p></div><div><p>{t('capstone')}</p><small>{t('copyright')}</small></div></div></footer>
  </>
}
