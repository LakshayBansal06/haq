import { lazy, StrictMode, Suspense, useEffect, useRef, useState, ViewTransition } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router'
import { CalendarHeart, FileSearch, Gauge, LayoutDashboard, Menu, ShieldCheck, SlidersHorizontal, Split, X, type LucideIcon } from 'lucide-react'
import './fonts.css'
import './css/themes.css'
import './css/base.css'
import './css/shell.css'
import './css/data.css'
import './css/home.css'
import './css/crash.css'
import './css/plan.css'
import './css/dash.css'
import './css/pages.css'
import './css/cinema.css'
import './css/print.css'
import { Customise } from './Customise.tsx'
import { useSmoothScroll } from './cinema.tsx'
import type { Key } from './i18n.ts'
import { useReveals, useStill } from './motion.ts'
import { PrefsProvider } from './prefs.tsx'
import { AppProvider, useWords } from './state.tsx'
import { useTitle } from './ui.tsx'
import Home from './pages/Home.tsx'

const Dashboard = lazy(() => import('./dash/Dashboard.tsx'))
const Crash = lazy(() => import('./pages/Crash.tsx'))
const Plan = lazy(() => import('./pages/Plan.tsx'))
const Compare = lazy(() => import('./pages/Compare.tsx'))
const Read = lazy(() => import('./pages/Read.tsx'))
const Proof = lazy(() => import('./pages/Proof.tsx'))
const Report = lazy(() => import('./pages/Report.tsx'))

const NAV: [string, Key, LucideIcon][] = [
  ['/dashboard', 'nav.dash', LayoutDashboard], ['/crash', 'nav.crash', Gauge], ['/plan', 'nav.plan', CalendarHeart],
  ['/compare', 'nav.compare.s', Split], ['/read', 'nav.read.s', FileSearch], ['/proof', 'nav.proof', ShieldCheck],
]

/** The mark: a prism that splits one beam into what the insurer pays and what the family pays. */
function Logo() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M1 16h9" stroke="var(--text)" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M16 4 27 24H5Z" fill="rgb(var(--glow) / 0.16)" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
      <path d="M21 14l10-5" stroke="var(--paid)" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M22 18l9 4" stroke="var(--cut)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  )
}

function NotFound() {
  const { t } = useWords()
  useTitle(t('nf.h'))
  return (
    <div className="page lost">
      <p className="lost-code" aria-hidden="true">404</p>
      <h1>{t('nf.h')}</h1>
      <p className="lead">{t('nf.p')}</p>
      <Link className="btn" to="/">{t('nf.a')}</Link>
    </div>
  )
}

function Loading() {
  const { t } = useWords()
  return <div className="page loading" role="status" aria-busy="true"><span className="pulse" aria-hidden="true"><Logo /></span><span className="scan" aria-hidden="true" /><p>{t('loading')}</p></div>
}

function Shell() {
  const { t, lang, setLang } = useWords()
  const { pathname } = useLocation()
  const still = useStill()
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState(false)
  const main = useRef<HTMLElement>(null)
  const burger = useRef<HTMLButtonElement>(null)
  const first = useRef(true)
  const moved = useRef(false)
  const started = useRef(pathname)
  if (pathname !== started.current) moved.current = true // the first page appears at once; only later ones cut in
  useReveals(pathname)
  useSmoothScroll()

  useEffect(() => { document.documentElement.dataset['motion'] = still ? 'still' : 'full' }, [still])
  useEffect(() => {
    setOpen(false)
    if (first.current) { first.current = false; return }
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [pathname])
  useEffect(() => {
    if (!open) return
    document.documentElement.classList.add('menu-open')
    const wide = matchMedia('(min-width: 62.01rem)')
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      burger.current?.focus()
    }
    const close = () => { if (wide.matches) setOpen(false) }
    window.addEventListener('keydown', esc)
    wide.addEventListener('change', close)
    return () => {
      document.documentElement.classList.remove('menu-open')
      window.removeEventListener('keydown', esc)
      wide.removeEventListener('change', close)
    }
  }, [open])

  return (
    <div className={pathname === '/' ? 'shell film' : 'shell app'}>
      <a className="skip" href="#main">{t('skip')}</a>
      <header className="top">
        <Link to="/" className="mark" aria-label="Haq"><Logo /><b>Haq</b><span lang="hi" aria-hidden="true">हक़</span></Link>
        <nav id="nav" className={open ? 'open' : ''} aria-label={t('nav.menu')}>
          {NAV.map(([to, k, Icon], i) => (
            <NavLink key={to} to={to} title={t(k)} style={{ '--i': i } as React.CSSProperties} onClick={() => setOpen(false)}><Icon size={18} aria-hidden="true" /><span>{t(k)}</span></NavLink>
          ))}
          <div className="nav-tools">
            <button className="ghost" onClick={() => { setOpen(false); setCustom(true) }} aria-haspopup="dialog"><SlidersHorizontal size={18} aria-hidden="true" /><span>{t('cz.open')}</span></button>
            <button className="ghost lang" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} lang={lang === 'en' ? 'hi' : 'en'}>{t('lang.other')}</button>
          </div>
        </nav>
        <div className="tools">
          <button className="ghost" onClick={() => setCustom(true)} aria-haspopup="dialog" aria-label={t('cz.open')} title={t('cz.open')}><SlidersHorizontal size={18} aria-hidden="true" /><span>{t('cz.open')}</span></button>
          <button className="ghost lang" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} lang={lang === 'en' ? 'hi' : 'en'}>{t('lang.other')}</button>
          <button ref={burger} className="ghost burger" aria-expanded={open} aria-controls="nav" aria-label={t(open ? 'nav.close' : 'nav.menu')} onClick={() => setOpen(!open)}>{open ? <X size={22} /> : <Menu size={22} />}</button>
        </div>
      </header>
      <main id="main" ref={main} tabIndex={-1} inert={open}>
        <Suspense fallback={<Loading />}>
          <ViewTransition key={pathname} enter={moved.current ? 'cut-in' : 'none'} exit="cut-out" default="none">
            <div className="route">
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/crash" element={<Crash />} />
                <Route path="/plan" element={<Plan />} />
                <Route path="/compare" element={<Compare />} />
                <Route path="/read" element={<Read />} />
                <Route path="/proof" element={<Proof />} />
                <Route path="/r/:id" element={<Report />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </div>
          </ViewTransition>
        </Suspense>
      </main>
      <footer className="foot" inert={open}>
        <div className="foot-in">
          <Link to="/" className="mark" aria-label="Haq"><Logo /><b>Haq</b><span lang="hi" aria-hidden="true">हक़</span></Link>
          <p>{t('disclaimer')}</p>
          <p className="foot-fine"><span>{t('foot.local')}</span><span>Haq · {new Date().getFullYear()}</span></p>
        </div>
      </footer>
      <Customise open={custom} onClose={() => setCustom(false)} />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><PrefsProvider><AppProvider><Shell /></AppProvider></PrefsProvider></BrowserRouter></StrictMode>,
)
