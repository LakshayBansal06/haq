import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react'
import { usePrefs } from './prefs.tsx'

type Motion = typeof import('./gsap.ts')

const reduce = matchMedia('(prefers-reduced-motion: reduce)')
interface Hints { connection?: { saveData?: boolean }; deviceMemory?: number }

function deviceIsStill(): boolean {
  const n = navigator as Navigator & Hints
  return reduce.matches || n.connection?.saveData === true || (n.deviceMemory ?? 8) <= 1 || navigator.hardwareConcurrency <= 1
}
const subscribe = (cb: () => void) => {
  reduce.addEventListener('change', cb)
  return () => reduce.removeEventListener('change', cb)
}
/** One decision for the whole app: move, or show the finished picture. The device's wish always wins. */
export const useStill = (): boolean => useSyncExternalStore(subscribe, deviceIsStill) || usePrefs().prefs.motion === 'off'

let gl: boolean | null = null
export function hasWebGL(): boolean {
  if (gl !== null) return gl
  try {
    const c = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
    gl = c !== null
    c?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    gl = false
  }
  return gl
}

/**
 * Runs a GSAP scene inside `ref`, fully reverted on cleanup. Never runs in still mode. The library is fetched only on
 * screens matching `media` and only once the element is within a screen of the viewport, so it never competes with
 * the first paint or the first taps.
 */
export function useScene<T extends HTMLElement>(build: (m: Motion, el: T) => void, deps: unknown[], media = 'all'): RefObject<T | null> {
  const ref = useRef<T>(null)
  const still = useStill()
  const latest = useRef(build)
  latest.current = build
  useEffect(() => {
    const el = ref.current
    if (still || !el) return
    let dead = false
    let ctx: { revert: () => void } | null = null
    let io: IntersectionObserver | null = null
    const mq = matchMedia(media)
    const load = () => {
      if (io || !mq.matches) return
      io = new IntersectionObserver(([e]) => {
        if (!e?.isIntersecting) return
        io?.disconnect()
        void import('./gsap.ts').then((m) => {
          if (dead) return
          ctx = m.gsap.context(() => latest.current(m, el), el)
          void document.fonts.ready.then(() => { if (!dead) m.ScrollTrigger.refresh() })
        })
      }, { rootMargin: '100% 0px 100% 0px' })
      io.observe(el)
    }
    load()
    mq.addEventListener('change', load)
    return () => {
      dead = true
      mq.removeEventListener('change', load)
      io?.disconnect()
      ctx?.revert()
    }
  }, [still, ...deps]) // eslint-disable-line
  return ref
}

/**
 * Cinematic entrances for [data-reveal]. Nothing is hidden until the reader actually scrolls, and then only what is
 * still below the fold, so print, full-page capture and a broken script always show the whole page.
 */
export function useReveals(key: string) {
  const still = useStill()
  useEffect(() => {
    if (still) return
    let io: IntersectionObserver | null = null
    const els = () => [...document.querySelectorAll<HTMLElement>('[data-reveal]')]
    const arm = () => {
      io = new IntersectionObserver((es) => {
        for (const e of es) {
          if (!e.isIntersecting) continue
          e.target.classList.replace('armed', 'in')
          io?.unobserve(e.target)
        }
      }, { rootMargin: '0px 0px -14% 0px' })
      for (const el of els()) {
        if (el.getBoundingClientRect().top < innerHeight) continue
        el.classList.add('armed')
        io.observe(el)
      }
    }
    const show = () => { for (const el of els()) el.classList.remove('armed') }
    window.addEventListener('scroll', arm, { once: true, passive: true })
    window.addEventListener('beforeprint', show)
    return () => {
      window.removeEventListener('scroll', arm)
      window.removeEventListener('beforeprint', show)
      io?.disconnect()
      for (const el of els()) el.classList.remove('armed', 'in')
    }
  }, [key, still])
}
