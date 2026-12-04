import { useEffect, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { inr, type Policy, type Result } from '@haq/engine'
import { hasWebGL, useStill } from '../motion.ts'
import { themeRGB, usePrefs } from '../prefs.tsx'
import { useWords } from '../state.tsx'
import type { Anchor, Phase, PrismGL } from './prism.gl.ts'

const SEEN = 'haq.opening'
const seenBefore = () => { try { return sessionStorage.getItem(SEEN) === '1' } catch { return true } }
/** Where the labels sit on the drawn prism, before or without WebGL (percent of the stage). */
const STILL: Record<Anchor, [number, number]> = { bill: [54, 80], paid: [80, 22], cut: [80, 74] }
const STILL_NARROW: Record<Anchor, [number, number]> = { bill: [6, 78], paid: [58, 16], cut: [58, 80] }
const NARROW = '(max-width: 62rem)'

/**
 * The opening: one bill passes through the policy's wording and splits into what the insurer pays and what the
 * family pays. The drawn prism and all three figures are always in the page; WebGL only ever lights them up.
 */
export function Prism({ result, policy }: { result: Result; policy: Policy }) {
  const { t } = useWords()
  const { prefs } = usePrefs()
  const still = useStill()
  const canvas = useRef<HTMLCanvasElement>(null)
  const gl = useRef<PrismGL | null>(null)
  const [live, setLive] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [at, setAt] = useState<Record<Anchor, [number, number]> | null>(null)
  const [, setPhase] = useState<Phase>('settled')
  const [narrow, setNarrow] = useState(() => matchMedia(NARROW).matches)
  useEffect(() => {
    const m = matchMedia(NARROW)
    const on = () => setNarrow(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  const bill = result.billed
  const family = result.familyPays
  const insurer = bill - family
  const share = bill > 0 ? family / bill : 0
  const pct = (x: number) => Math.round((x / Math.max(1, bill)) * 100)
  const ms = prefs.motion === 'calm' ? 3600 : 2600

  useEffect(() => {
    const c = canvas.current
    const box = c?.parentElement
    if (!c || !box || still || !hasWebGL()) return
    let dead = false
    let io: IntersectionObserver | null = null
    let timer = 0
    // labels follow their beams but never leave the frame
    const place = () => {
      if (!gl.current) return
      const a = gl.current.anchors()
      const W = box.clientWidth, H = box.clientHeight
      // labels hang from their left edge; keep each wholly inside the frame
      const fit = ([x, y]: [number, number]): [number, number] => [Math.min(W - 150, Math.max(16, x)), Math.min(H * 0.88, Math.max(H * 0.12, y))]
      setAt({ bill: fit(a.bill), paid: fit(a.paid), cut: fit(a.cut) })
    }
    const ro = new ResizeObserver(() => { gl.current?.resize(box.clientWidth, box.clientHeight); place() })
    const fine = matchMedia('(hover: hover) and (pointer: fine)')
    const look = (e: globalThis.PointerEvent) => {
      if (!fine.matches) return
      const r = box.getBoundingClientRect()
      gl.current?.look(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1)
    }
    const skip = () => { gl.current?.finish(); setPlaying(false) }
    const lost = (e: Event) => { e.preventDefault(); setLive(false) }
    const start = () => void import('./prism.gl.ts').then(({ createPrism }) => {
      if (dead) return
      try {
        const g = createPrism(c, share, { stage: themeRGB('--bg'), paid: themeRGB('--paid'), cut: themeRGB('--cut'), accent: themeRGB('--accent'), text: themeRGB('--text') }, ms, (p) => { if (!dead) setPhase(p) })
        gl.current = g
        g.resize(box.clientWidth, box.clientHeight)
        place()
        ro.observe(box)
        io = new IntersectionObserver(([e]) => g.setVisible(e!.isIntersecting))
        io.observe(box)
        setLive(true)
        if (!seenBefore()) {
          try { sessionStorage.setItem(SEEN, '1') } catch { /* plays again next visit */ }
          g.play()
          setPlaying(true)
          timer = window.setTimeout(() => setPlaying(false), ms * 1.1)
          window.addEventListener('keydown', skip, { once: true })
        }
        window.addEventListener('pointermove', look, { passive: true })
        c.addEventListener('webglcontextlost', lost)
      } catch {
        setLive(false)
      }
    }, () => undefined)
    const idle = requestAnimationFrame(() => requestAnimationFrame(start)) // the headline never waits for this
    return () => {
      dead = true
      cancelAnimationFrame(idle)
      clearTimeout(timer)
      ro.disconnect()
      io?.disconnect()
      window.removeEventListener('pointermove', look)
      window.removeEventListener('keydown', skip)
      c.removeEventListener('webglcontextlost', lost)
      gl.current?.dispose()
      gl.current = null
      setLive(false)
      setPlaying(false)
      setAt(null)
    }
  }, [still, share, ms, prefs.theme, prefs.accent])

  const still0 = narrow ? STILL_NARROW : STILL
  const pos = (k: Anchor): React.CSSProperties => (live && at ? { left: at[k][0], top: at[k][1] } : { left: `${still0[k][0]}%`, top: `${still0[k][1]}%` })
  const bw = (x: number) => 6 + Math.round(30 * x) // drawn beam width, in viewBox units

  return (
    <figure className="prism-stage" aria-label={t('prism.alt', { bill: inr(bill), insurer: policy.insurer, paid: inr(insurer), cut: inr(family) })}>
      <svg className={`prism-still${live ? ' under' : ''}`} viewBox={narrow ? "0 0 800 500" : "-260 0 1060 500"} preserveAspectRatio={narrow ? "xMidYMid slice" : "xMaxYMid slice"} aria-hidden="true">
        <defs>
          <linearGradient id="ps-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--text)" stopOpacity="0.22" /><stop offset="1" stopColor="var(--text)" stopOpacity="0.04" /></linearGradient>
          <radialGradient id="ps-glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="var(--accent)" stopOpacity="0.28" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></radialGradient>
        </defs>
        <circle cx="400" cy="250" r="230" fill="url(#ps-glow)" />
        <path d="M-10 285 L352 250" stroke="var(--text)" strokeOpacity="0.32" strokeWidth={bw(1)} strokeLinecap="round" />
        <path d={`M448 238 L820 ${238 - 150}`} stroke="var(--paid)" strokeWidth={bw(1 - share)} strokeLinecap="round" />
        <path d={`M446 262 L820 ${262 + 150}`} stroke="var(--cut)" strokeWidth={bw(share)} strokeLinecap="round" />
        <path d="M400 130 L490 300 L310 300 Z" fill="url(#ps-glass)" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
        <path d="M400 130 L420 300" stroke="var(--accent)" strokeOpacity="0.35" strokeWidth="1.5" />
      </svg>
      <canvas ref={canvas} className={live ? '' : 'under'} aria-hidden="true" />
      <p className="beam-tag tag-bill" style={pos('bill')}><span>{t('prism.bill')}</span><b>{inr(bill)}</b></p>
      <p className="beam-tag tag-paid" style={pos('paid')}><span>{t('prism.paid')}</span><b>{inr(insurer)}</b><em>{t('prism.share', { p: pct(insurer) })}</em></p>
      <p className="beam-tag tag-cut" style={pos('cut')}><span>{t('prism.cut')}</span><b>{inr(family)}</b><em>{t('prism.share', { p: pct(family) })}</em></p>
      {live && (playing
        ? <button className="ghost scene-btn" onClick={() => { gl.current?.finish(); setPlaying(false) }}>{t('home.skip')}</button>
        : <button className="ghost scene-btn" onClick={() => { gl.current?.play(); setPlaying(true); window.setTimeout(() => setPlaying(false), ms * 1.1) }}><RotateCcw size={16} aria-hidden="true" />{t('crash.replay')}</button>)}
    </figure>
  )
}
