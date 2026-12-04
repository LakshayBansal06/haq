import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Pause, Play } from 'lucide-react'
import { useStill } from './motion.ts'
import { usePrefs } from './prefs.tsx'
import { useWords } from './state.tsx'

/** Smooth wheel scrolling on desktop pointers only. Touch, keyboard and reduced motion keep native scrolling. */
export function useSmoothScroll() {
  const still = useStill()
  const { prefs } = usePrefs()
  useEffect(() => {
    if (still || prefs.motion !== 'full' || !matchMedia('(pointer: fine)').matches) return
    let lenis: { destroy: () => void } | null = null
    let dead = false
    void import('lenis').then(({ default: Lenis }) => {
      if (dead) return
      lenis = new Lenis({ autoRaf: true, lerp: 0.11, wheelMultiplier: 0.95, prevent: (node: HTMLElement) => !!node.closest('dialog, .scroll, .tile-body') })
    })
    return () => {
      dead = true
      lenis?.destroy()
    }
  }, [still, prefs.motion])
}

/**
 * Words light up as the reader scrolls through them. Until the reader starts scrolling every word is fully lit,
 * so print, capture and still mode read normally.
 */
export function LitText({ text, as: Tag = 'p' }: { text: string; as?: 'p' | 'h2' }) {
  const ref = useRef<HTMLElement>(null)
  const still = useStill()
  const words = text.split(/(\s+)/).filter((w) => w.trim())
  useEffect(() => {
    const el = ref.current
    if (still || !el) return
    let raf = 0
    const update = () => {
      raf = 0
      const r = el.getBoundingClientRect()
      const p = (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.45)
      el.style.setProperty('--p', String(Math.max(0, Math.min(1, p))))
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update) }
    const arm = () => {
      if (el.getBoundingClientRect().top < innerHeight * 0.85) return
      el.classList.add('lit')
      update()
      window.addEventListener('scroll', onScroll, { passive: true })
    }
    window.addEventListener('scroll', arm, { once: true, passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', arm)
      window.removeEventListener('scroll', onScroll)
      el.classList.remove('lit')
    }
  }, [still, text])
  return (
    <Tag ref={ref as never} className="littext" style={{ '--n': words.length } as React.CSSProperties}>
      {words.map((w, i) => <span key={i} className={/[₹\d]/.test(w) ? 'num' : undefined} style={{ '--i': i } as React.CSSProperties}>{w} </span>)}
    </Tag>
  )
}

/** A running strip of real figures. Anything that moves for more than five seconds can be paused. */
export function Ticker({ items }: { items: ReactNode[] }) {
  const { t } = useWords()
  const still = useStill()
  const [paused, setPaused] = useState(false)
  return (
    <div className={`ticker${paused || still ? ' paused' : ''}`}>
      <div className="ticker-track" aria-hidden="true">
        {[0, 1].map((k) => <p key={k}>{items.map((x, i) => <span key={i}>{x}<i /></span>)}</p>)}
      </div>
      <ul className="vh">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
      {!still && <button className="icon ticker-btn" aria-label={t(paused ? 'cine.play' : 'cine.pause')} onClick={() => setPaused(!paused)}>{paused ? <Play size={16} /> : <Pause size={16} />}</button>}
    </div>
  )
}

/** Buttons lean a few pixels toward a fine pointer. */
export function useMagnetic(selector: string) {
  const still = useStill()
  useEffect(() => {
    if (still || !matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const els = [...document.querySelectorAll<HTMLElement>(selector)]
    const offs = els.map((el) => {
      const move = (e: globalThis.PointerEvent) => {
        const r = el.getBoundingClientRect()
        el.style.translate = `${((e.clientX - r.left) / r.width - 0.5) * 8}px ${((e.clientY - r.top) / r.height - 0.5) * 8}px`
      }
      const leave = () => { el.style.translate = '' }
      el.addEventListener('pointermove', move)
      el.addEventListener('pointerleave', leave)
      return () => {
        el.removeEventListener('pointermove', move)
        el.removeEventListener('pointerleave', leave)
        el.style.translate = ''
      }
    })
    return () => offs.forEach((f) => f())
  }, [still, selector])
}
