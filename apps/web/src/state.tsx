import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { POLICIES, PolicySchema, StaySchema, policyById, rupees, type Policy, type Stay } from '@haq/engine'
import { translate, type Key, type Lang } from './i18n.ts'

export const SAMPLE_STAY: Stay = {
  sumInsured: rupees(500000), bonus: 0, used: 0, monthsCovered: 60, condition: 'general', ped: null, differentialBilling: null, inNetwork: null, zone: null,
  roomRate: rupees(8000), roomDays: 4, icuRate: 0, icuDays: 0,
  items: { doctor: rupees(40000), ot: rupees(30000), medicines: rupees(20000), consumables: rupees(10000), implants: rupees(50000), diagnostics: rupees(15000), nonMedical: rupees(3000) },
}

// sessionStorage: a shared phone should not keep someone's illness after the tab closes.
function load<T>(key: string, parse: (x: unknown) => T, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key)
    return raw === null ? fallback : parse(JSON.parse(raw))
  } catch {
    return fallback
  }
}
function save(key: string, value: unknown) {
  try { sessionStorage.setItem(key, JSON.stringify(value)) } catch { /* private mode: keep going in memory */ }
}

function firstLang(): Lang {
  try {
    const l = localStorage.getItem('haq.lang')
    if (l === 'hi' || l === 'en') return l
  } catch { /* storage blocked */ }
  return navigator.language.startsWith('hi') ? 'hi' : 'en'
}

interface App {
  lang: Lang
  setLang: (l: Lang) => void
  t: (k: Key, v?: Record<string, string | number>) => string
  policies: Policy[]
  policy: Policy
  setPolicyId: (id: string) => void
  setUploaded: (p: Policy) => void
  stay: Stay
  setStay: (s: Stay) => void
}
const Ctx = createContext<App | null>(null)
type Words = Pick<App, 'lang' | 'setLang' | 't'>
/** Language alone, so labels and results do not re-render on every keystroke in a form. */
const WordsCtx = createContext<Words | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(firstLang)
  const [uploaded, setUploadedState] = useState<Policy | null>(() => load('haq.uploaded', (x) => (x ? PolicySchema.parse(x) : null), null))
  const [policyId, setPolicyIdState] = useState<string>(() => load('haq.policy', String, 'arogya-digit'))
  const [stay, setStayState] = useState<Stay>(() => load('haq.stay', (x) => StaySchema.parse(x), SAMPLE_STAY))

  useEffect(() => { document.documentElement.lang = lang }, [lang])

  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    try { localStorage.setItem('haq.lang', l) } catch { /* storage blocked */ }
  }, [])
  const setPolicyId = useCallback((id: string) => { setPolicyIdState(id); save('haq.policy', id) }, [])
  const setUploaded = useCallback((p: Policy) => {
    setUploadedState(p)
    save('haq.uploaded', p)
    setPolicyIdState(p.id)
    save('haq.policy', p.id)
  }, [])
  const setStay = useCallback((s: Stay) => { setStayState(s); save('haq.stay', s) }, [])

  const words = useMemo<Words>(() => ({ lang, setLang, t: (k, v) => translate(lang, k, v) }), [lang, setLang])
  const value = useMemo<App>(() => ({
    ...words,
    policies: uploaded ? [...POLICIES, uploaded] : POLICIES,
    policy: (policyId === 'uploaded' ? uploaded : policyById(policyId)) ?? POLICIES[0]!,
    setPolicyId, setUploaded, stay, setStay,
  }), [words, uploaded, policyId, setPolicyId, setUploaded, stay, setStay])
  return <WordsCtx.Provider value={words}><Ctx.Provider value={value}>{children}</Ctx.Provider></WordsCtx.Provider>
}

export function useApp(): App {
  const v = useContext(Ctx)
  if (!v) throw new Error('AppProvider is missing')
  return v
}

export function useWords(): Words {
  const v = useContext(WordsCtx)
  if (!v) throw new Error('AppProvider is missing')
  return v
}

/** Drops answers that the newly chosen policy cannot use. */
export const fitStay = (p: Policy, s: Stay): Stay => ({
  ...s,
  zone: p.zoneCopay?.options.some((o) => o.id === s.zone) ? s.zone : null,
  sumInsured: p.siOptions.includes(s.sumInsured) ? s.sumInsured : (p.siOptions.find((x) => x >= s.sumInsured) ?? p.siOptions.at(-1)!),
})

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`/api${path}`, { ...init, headers: { ...(init?.body ? { 'content-type': 'application/json' } : {}), ...init?.headers } })
  if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? `HTTP ${r.status}`)
  return (r.status === 204 ? undefined : await r.json()) as T
}
