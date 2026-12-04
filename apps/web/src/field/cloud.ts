import { PROFILES, ROOM_RATES, crashTest, evaluate, stayFromProfile, type Crash, type CrashReport, type Facts, type Policy } from '@haq/engine'

const COLS = ROOM_RATES.length
const FIRST = ROOM_RATES[0]!
const STEP = ROOM_RATES[1]! - FIRST
/** Share 0 to 1 is drawn between these, so points on the edges are not cut in half. */
const PAD = 0.03

type Key = [profile: number, rate: number, days: number, icuRate: number, icuDays: number, facts: Facts]

/** Every stay the engine searched, as plot positions. Nothing here is sampled or invented. */
export interface Cloud { n: number; xy: Float32Array; seed: Float32Array; keys: Key[]; byColumn: number[][]; sorted: Uint32Array; worst: number }
/** The worst covered stay for each treatment, worst first; a treatment the policy refuses outright says so. */
export interface Ranked { profile: string; i: number; share: number; family: number; bill: number; refused: boolean }
/** Across every stay searched: the middle family share, and how many stays leave the family a quarter or more. */
export interface Spread { median: number; heavy: number }

/** Plot x of a rent, 0 to 1. Rents between columns land between them. */
export const xOf = (rate: number): number => ((rate - FIRST) / STEP + 0.5) / COLS
export const yOf = (share: number): number => PAD + share * (1 - 2 * PAD)
export const X_TICKS = [0, 3, 8, 13, 18].map((i) => ROOM_RATES[i]!)

export function buildCloud(p: Policy, o: { sumInsured: number; monthsCovered: number }): { report: CrashReport; cloud: Cloud; ranked: Ranked[]; spread: Spread } {
  const keys: Key[] = []
  const share: number[] = []
  const best = new Map<number, Ranked>()
  const report = crashTest(p, {
    ...o,
    visit: (c) => {
      const pi = PROFILES.findIndex((x) => x.id === c.profile)
      const s = c.result.familyPays / c.result.billed
      const refused = !!c.result.totals.waiting
      const was = best.get(pi)
      if (!was || (was.refused && !refused) || (!refused && s > was.share)) best.set(pi, { profile: c.profile, i: keys.length, share: s, family: c.result.familyPays, bill: c.result.billed, refused })
      keys.push([pi, c.stay.roomRate, c.stay.roomDays, c.stay.icuRate, c.stay.icuDays, c.facts])
      share.push(s)
    },
  })
  const n = keys.length
  const xy = new Float32Array(n * 2)
  const seed = new Float32Array(n)
  const byColumn: number[][] = Array.from({ length: COLS }, () => [])
  const w = report.worstShare
  let worst = 0
  for (let i = 0; i < n; i++) {
    const k = keys[i]!
    const s = ((i * 2654435761) >>> 0) / 2 ** 32 // a fixed spread per stay, so the picture never jumps
    seed[i] = s
    xy[i * 2] = xOf(k[1]) + ((s - 0.5) * 0.74) / COLS
    xy[i * 2 + 1] = yOf(share[i]!)
    byColumn[(k[1] - FIRST) / STEP]!.push(i)
    if (k[1] === w.stay.roomRate && k[2] === w.stay.roomDays && k[3] === w.stay.icuRate && k[4] === w.stay.icuDays && PROFILES[k[0]]!.id === w.profile
      && k[5].differentialBilling === w.facts.differentialBilling && k[5].inNetwork === w.facts.inNetwork && k[5].zone === w.facts.zone) worst = i
  }
  const sorted = Uint32Array.from(keys.keys()).sort((a, b) => share[a]! - share[b]!)
  const ranked = [...best.values()].sort((a, b) => Number(a.refused) - Number(b.refused) || b.share - a.share)
  const spread = { median: n ? share[sorted[Math.floor(n / 2)]!]! : 0, heavy: share.filter((x) => x >= 0.25).length }
  return { report, cloud: { n, xy, seed, keys, byColumn, sorted, worst }, ranked, spread }
}

/** Rebuilds one stay through the engine, rather than keeping tens of thousands of results in memory. */
export function crashAt(p: Policy, c: Cloud, i: number, o: { sumInsured: number; monthsCovered: number }): Crash {
  const [pi, roomRate, roomDays, icuRate, icuDays, facts] = c.keys[i]!
  const pr = PROFILES[pi]!
  const stay = stayFromProfile(pr, { ...o, roomRate, roomDays, icuRate, icuDays })
  return { profile: pr.id, stay, facts, result: evaluate(p, stay, facts) }
}

export function nearest(c: Cloud, px: number, py: number, w: number, h: number, reach: number): number | null {
  const col = Math.max(0, Math.min(COLS - 1, Math.floor((px / w) * COLS)))
  let best: number | null = null
  let bestD = reach * reach
  for (const k of [col - 1, col, col + 1]) {
    for (const i of c.byColumn[k] ?? []) {
      const dx = c.xy[i * 2]! * w - px
      const dy = (1 - c.xy[i * 2 + 1]!) * h - py
      const d = dx * dx + dy * dy
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
  }
  return best
}

/** The still picture: same points, drawn once. */
export function drawStill(canvas: HTMLCanvasElement, c: Cloud, w: number, h: number, paid: number[], cut: number[]) {
  const dpr = Math.min(2, window.devicePixelRatio)
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  const g = canvas.getContext('2d')
  if (!g) return
  g.scale(dpr, dpr)
  const r = Math.max(1.1, Math.min(2.5, w / 380))
  g.globalAlpha = 0.62
  for (let i = 0; i < c.n; i++) {
    const y = c.xy[i * 2 + 1]!
    const t = Math.max(0, Math.min(1, (y - 0.02) / 0.58))
    const m = t * t * (3 - 2 * t)
    g.fillStyle = `rgb(${[0, 1, 2].map((k) => Math.round((paid[k]! + (cut[k]! - paid[k]!) * m) * 255)).join(' ')})`
    g.beginPath()
    g.arc(c.xy[i * 2]! * w, (1 - y) * h, r, 0, 7)
    g.fill()
  }
}
