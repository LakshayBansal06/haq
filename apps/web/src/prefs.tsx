import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'

export const THEMES = ['monsoon', 'midnight', 'daylight', 'sand'] as const
export type Theme = (typeof THEMES)[number]
export const DARK: Record<Theme, boolean> = { monsoon: true, midnight: true, daylight: false, sand: false }
export const ACCENTS = ['theme', 'lime', 'aqua', 'amber', 'silver'] as const
export type Accent = (typeof ACCENTS)[number]
/** [on dark themes, on light themes]; both pass AA as text on every panel of that kind. */
const ACCENT: Record<Exclude<Accent, 'theme'>, [string, string]> = {
  lime: ['#c9f25f', '#456300'], aqua: ['#5ce8d5', '#00655f'], amber: ['#ffc65c', '#7d4b00'], silver: ['#dfe8ee', '#33424a'],
}

export interface Tile { id: string; w: 1 | 2 | 3 | 4 }
export interface Prefs {
  theme: Theme
  accent: Accent
  density: 'comfort' | 'compact'
  size: 'normal' | 'large' | 'larger'
  motion: 'full' | 'calm' | 'off'
  corners: 'sharp' | 'soft' | 'round'
  rail: 'wide' | 'narrow'
  tiles: Tile[]
}

export const PRESETS: Record<'family' | 'judge' | 'analyst', Tile[]> = {
  family: [{ id: 'pays', w: 2 }, { id: 'ask', w: 2 }, { id: 'controls', w: 1 }, { id: 'rooms', w: 3 }, { id: 'river', w: 3 }, { id: 'waiting', w: 1 }, { id: 'readings', w: 2 }, { id: 'compare', w: 2 }],
  judge: [{ id: 'multiplier', w: 1 }, { id: 'field', w: 3 }, { id: 'river', w: 2 }, { id: 'compare', w: 2 }, { id: 'zones', w: 2 }, { id: 'ask', w: 1 }, { id: 'proof', w: 1 }],
  analyst: [{ id: 'controls', w: 1 }, { id: 'pays', w: 3 }, { id: 'ledger', w: 2 }, { id: 'zones', w: 2 }, { id: 'field', w: 2 }, { id: 'rooms', w: 2 }, { id: 'readings', w: 2 }, { id: 'waiting', w: 1 }, { id: 'proof', w: 1 }],
}

/** Until someone picks a look, Haq follows the device: the light studio by day, Night otherwise. */
const systemTheme = (): Theme => (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches ? 'daylight' : 'monsoon')
const BASE: Prefs = { theme: 'monsoon', accent: 'theme', density: 'comfort', size: 'normal', motion: 'full', corners: 'soft', rail: 'wide', tiles: PRESETS.family }
const KEY = 'haq.prefs'

const oneOf = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d)
function load(): Prefs {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>
    const tiles = Array.isArray(x.tiles) ? x.tiles.filter((t) => typeof t?.id === 'string' && [1, 2, 3, 4].includes(t.w)) : BASE.tiles
    return {
      theme: oneOf(x.theme, THEMES, systemTheme()), accent: oneOf(x.accent, ACCENTS, BASE.accent), density: oneOf(x.density, ['comfort', 'compact'], BASE.density),
      size: oneOf(x.size, ['normal', 'large', 'larger'], BASE.size), motion: oneOf(x.motion, ['full', 'calm', 'off'], BASE.motion),
      corners: oneOf(x.corners, ['sharp', 'soft', 'round'], BASE.corners), rail: oneOf(x.rail, ['wide', 'narrow'], BASE.rail), tiles,
    }
  } catch {
    return { ...BASE, theme: systemTheme() }
  }
}

interface Ctx { prefs: Prefs; set: (p: Partial<Prefs>) => void; reset: () => void }
const C = createContext<Ctx | null>(null)

/** Looks and layout only. Nothing about anyone's health is stored here. */
export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(load)
  const set = useCallback((p: Partial<Prefs>) => {
    setPrefs((old) => {
      const next = { ...old, ...p }
      try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* keep it for this visit */ }
      return next
    })
  }, [])
  const reset = useCallback(() => set({ ...BASE, theme: systemTheme() }), [set])

  useLayoutEffect(() => {
    const d = document.documentElement
    d.dataset['theme'] = prefs.theme
    d.dataset['density'] = prefs.density
    d.dataset['size'] = prefs.size
    d.dataset['corners'] = prefs.corners
    d.dataset['rail'] = prefs.rail
    d.dataset['pace'] = prefs.motion
    if (prefs.accent === 'theme') {
      d.style.removeProperty('--accent')
      d.style.removeProperty('--on-accent')
    } else {
      d.style.setProperty('--accent', ACCENT[prefs.accent][DARK[prefs.theme] ? 0 : 1])
      d.style.setProperty('--on-accent', DARK[prefs.theme] ? '#08130f' : '#ffffff')
    }
    // read back after the frame: reading computed style here would force a full style pass before first paint
    const id = requestAnimationFrame(() => setTimeout(() => document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(d).getPropertyValue('--bg').trim())))
    return () => cancelAnimationFrame(id)
  }, [prefs])

  return <C.Provider value={useMemo(() => ({ prefs, set, reset }), [prefs, set, reset])}>{children}</C.Provider>
}

export function usePrefs(): Ctx {
  const v = useContext(C)
  if (!v) throw new Error('PrefsProvider is missing')
  return v
}

/** Theme colours as 0 to 1 triples, for the WebGL scenes. */
export function themeRGB(name: string): [number, number, number] {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const n = parseInt(v.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
