import { DEFAULT_READINGS, evaluate } from './evaluate.ts'
import type { Paise } from './money.ts'
import type { Facts, Policy, Readings, Result, Stay } from './types.ts'

export type FactKey = keyof Facts
export interface World { facts: Facts; readings: Readings; result: Result }

interface Axis<K extends string> { key: K; values: unknown[] }

/** Only unknowns that can change this policy's answer are opened. Everything else is fixed so it cannot pad the range. */
export function openFacts(p: Policy, s: Stay): Axis<FactKey>[] {
  const out: Axis<FactKey>[] = []
  if (s.differentialBilling === null && p.proportionate?.differentialExempt) out.push({ key: 'differentialBilling', values: [true, false] })
  if (s.ped === null && s.monthsCovered < p.waiting.pedMonths) out.push({ key: 'ped', values: [true, false] })
  if (s.inNetwork === null && p.nonNetworkCopay) out.push({ key: 'inNetwork', values: [true, false] })
  if (s.zone === null && p.zoneCopay) out.push({ key: 'zone', values: p.zoneCopay.options.map((o) => o.id) })
  return out
}

export function openReadings(p: Policy, s: Stay): Axis<keyof Readings>[] {
  const out: Axis<keyof Readings>[] = []
  const pr = p.proportionate
  if (pr && (s.items.nursing ?? 0) > 0) out.push({ key: 'ratioBasis', values: ['room', 'roomAndNursing'] })
  if (pr?.scope === 'allExceptMedicines' && (s.items.consumables ?? 0) > 0) out.push({ key: 'consumables', values: ['separate', 'medicine'] })
  if (pr && s.icuDays > 0 && s.roomDays > 0) out.push({ key: 'mixedStay', values: ['lower', 'weighted'] })
  if (p.copay || p.zoneCopay || p.nonNetworkCopay) out.push({ key: 'copayOrder', values: ['capFirst', 'copayFirst'] })
  return out
}

function product(axes: Axis<string>[]): Record<string, unknown>[] {
  return axes.reduce<Record<string, unknown>[]>((acc, a) => acc.flatMap((o) => a.values.map((v) => ({ ...o, [a.key]: v }))), [{}])
}

export function worlds(p: Policy, s: Stay): World[] {
  const base: Facts = { differentialBilling: s.differentialBilling ?? true, ped: s.ped ?? false, inNetwork: s.inNetwork ?? true, zone: s.zone }
  const out: World[] = []
  for (const f of product(openFacts(p, s))) {
    for (const r of product(openReadings(p, s))) {
      const facts = { ...base, ...f } as Facts
      const readings = { ...DEFAULT_READINGS, ...r } as Readings
      out.push({ facts, readings, result: evaluate(p, s, facts, readings) })
    }
  }
  return out
}

function span(ws: World[]): [Paise, Paise] {
  let lo = Infinity
  let hi = -Infinity
  for (const w of ws) {
    lo = Math.min(lo, w.result.familyPays)
    hi = Math.max(hi, w.result.familyPays)
  }
  return [lo, hi]
}

export interface Question {
  key: FactKey
  saves: Paise
  widthBefore: Paise
  widthAfter: Paise
  answers: { value: Facts[FactKey]; low: Paise; high: Paise }[]
}
export interface ReadingGap {
  key: keyof Readings
  gap: Paise
  values: { value: string; low: Paise; high: Paise }[]
}
export interface Plan { low: World; high: World; worlds: number; questions: Question[]; readings: ReadingGap[] }

/** The range over every open fact and every defensible reading, plus what settling each one is worth. */
export function plan(p: Policy, s: Stay): Plan {
  const ws = worlds(p, s)
  const [lo, hi] = span(ws)

  const questions = openFacts(p, s).map(({ key, values }): Question => {
    const answers = (values as Facts[FactKey][]).map((value) => {
      const [low, high] = span(ws.filter((w) => w.facts[key] === value))
      return { value, low, high }
    })
    // Answers are weighted equally because nothing better is known; the interface says so.
    const widthAfter = Math.round(answers.reduce((t, a) => t + a.high - a.low, 0) / answers.length)
    return { key, saves: hi - lo - widthAfter, widthBefore: hi - lo, widthAfter, answers }
  }).sort((a, b) => b.saves - a.saves)

  const readings = openReadings(p, s).map(({ key, values }): ReadingGap => {
    const groups = new Map<string, Paise[]>()
    for (const w of ws) {
      const rest = JSON.stringify([w.facts, { ...w.readings, [key]: null }])
      groups.set(rest, [...(groups.get(rest) ?? []), w.result.familyPays])
    }
    let gap = 0
    for (const v of groups.values()) gap = Math.max(gap, Math.max(...v) - Math.min(...v))
    return {
      key,
      gap,
      values: (values as string[]).map((value) => {
        const [low, high] = span(ws.filter((w) => w.readings[key] === value))
        return { value, low, high }
      }),
    }
  }).filter((x) => x.gap > 0).sort((a, b) => b.gap - a.gap)

  return {
    low: ws.find((w) => w.result.familyPays === lo)!,
    high: ws.find((w) => w.result.familyPays === hi)!,
    worlds: ws.length,
    questions,
    readings,
  }
}
