import { DEFAULT_READINGS, evaluate, perDayLimit } from './evaluate.ts'
import { rupees, type Paise } from './money.ts'
import type { Condition, Facts, Policy, Result, Rule, Stay } from './types.ts'

export interface Profile {
  id: string
  condition: Condition
  days: [number, number]
  icuDays: [number, number]
  /** per stay, plus a per-day part for the daily charges */
  fixed: Stay['items']
  daily: Stay['items']
}

/** Illustrative bills, not price data. The app labels them so and lets the family replace every number. */
export const PROFILES: Profile[] = [
  { id: 'dengue', condition: 'general', days: [3, 8], icuDays: [0, 2], fixed: { diagnostics: rupees(14000), nonMedical: rupees(2500) }, daily: { nursing: rupees(800), doctor: rupees(3000), medicines: rupees(4000), consumables: rupees(1200) } },
  { id: 'appendix', condition: 'general', days: [2, 5], icuDays: [0, 1], fixed: { doctor: rupees(45000), ot: rupees(35000), diagnostics: rupees(12000), consumables: rupees(14000), nonMedical: rupees(3000) }, daily: { nursing: rupees(900), medicines: rupees(3500) } },
  { id: 'angioplasty', condition: 'cardiac', days: [2, 4], icuDays: [1, 3], fixed: { doctor: rupees(80000), ot: rupees(70000), implants: rupees(90000), diagnostics: rupees(25000), consumables: rupees(30000), nonMedical: rupees(4000), ambulance: rupees(3500) }, daily: { nursing: rupees(1200), medicines: rupees(6000) } },
  { id: 'knee', condition: 'jointReplacement', days: [4, 7], icuDays: [0, 1], fixed: { doctor: rupees(90000), ot: rupees(60000), implants: rupees(120000), diagnostics: rupees(18000), consumables: rupees(25000), nonMedical: rupees(4500) }, daily: { nursing: rupees(1200), medicines: rupees(4500) } },
  { id: 'cataract', condition: 'cataract', days: [1, 1], icuDays: [0, 0], fixed: { doctor: rupees(25000), ot: rupees(18000), implants: rupees(22000), diagnostics: rupees(3000), consumables: rupees(4000) }, daily: { medicines: rupees(2000) } },
]

export function stayFromProfile(pr: Profile, o: { sumInsured: Paise; monthsCovered: number; roomRate: Paise; roomDays: number; icuRate: Paise; icuDays: number }): Stay {
  const items: Stay['items'] = { ...pr.fixed }
  for (const [k, v] of Object.entries(pr.daily) as [keyof Stay['items'], Paise][]) items[k] = (items[k] ?? 0) + v * (o.roomDays + o.icuDays)
  return { ...o, bonus: 0, used: 0, condition: pr.condition, ped: null, differentialBilling: null, inNetwork: null, zone: null, items }
}

export interface Crash { profile: string; stay: Stay; facts: Facts; result: Result }
export interface Zone { rule: Rule; worst: Crash; amount: Paise }
export interface CrashReport {
  searched: number
  /** the stay where the family carries the largest share of the bill, among covered stays */
  worstShare: Crash
  /** the stay where the room choice alone costs the most, against the same stay in a room at the limit */
  worstRoom: { crash: Crash; safe: Result; avoidable: Paise; extraRent: Paise; perRupee: number } | null
  zones: Zone[]
}

export const ROOM_RATES: Paise[] = Array.from({ length: 19 }, (_, i) => rupees(2000 + i * 1000))
const ICU_RATES: Paise[] = [rupees(6000), rupees(10000), rupees(15000), rupees(20000)]

/**
 * Exhaustive over a bounded space: every profile, room rate, length of stay, ICU pattern and billing fact.
 * "Worst" means worst in this space, nothing wider.
 */
export function crashTest(p: Policy, o: { sumInsured: Paise; monthsCovered: number; profiles?: string[]; /** called once per stay searched, in search order */ visit?: (c: Crash) => void }): CrashReport {
  const cover = { sumInsured: o.sumInsured, monthsCovered: o.monthsCovered }
  const differential = p.proportionate?.differentialExempt ? [true, false] : [true]
  const network = p.nonNetworkCopay ? [true, false] : [true]
  const zones = p.zoneCopay ? p.zoneCopay.options.map((x) => x.id) : [null]
  const limit = perDayLimit(p.room, o.sumInsured)

  let searched = 0
  let worstShare: Crash | null = null
  let worstRoom: CrashReport['worstRoom'] = null
  const byRule = new Map<Rule, Zone>()
  let waitingOnly: Crash | null = null

  for (const pr of PROFILES) {
    if (o.profiles && !o.profiles.includes(pr.id)) continue
    for (const roomRate of ROOM_RATES) for (let days = pr.days[0]; days <= pr.days[1]; days++) for (let icuDays = pr.icuDays[0]; icuDays <= pr.icuDays[1]; icuDays++) {
      for (const icuRate of icuDays ? ICU_RATES : [0]) {
        const stay = stayFromProfile(pr, { ...cover, roomRate, roomDays: days, icuRate, icuDays })
        for (const differentialBilling of differential) for (const inNetwork of network) for (const zone of zones) {
          searched++
          const facts: Facts = { ped: false, differentialBilling, inNetwork, zone }
          const result = evaluate(p, stay, facts, DEFAULT_READINGS)
          const crash: Crash = { profile: pr.id, stay, facts, result }
          o.visit?.(crash)
          for (const [rule, amount] of Object.entries(result.totals) as [Rule, Paise][]) {
            const best = byRule.get(rule)
            if (!best || amount > best.amount) byRule.set(rule, { rule, worst: crash, amount })
          }
          if (result.totals.waiting) {
            waitingOnly ??= crash
            continue
          }
          if (!worstShare || result.familyPays * worstShare.result.billed > worstShare.result.familyPays * result.billed) worstShare = crash
          if (limit !== null && roomRate > limit) {
            const safe = evaluate(p, { ...stay, roomRate: limit }, facts, DEFAULT_READINGS)
            const avoidable = result.familyPays - safe.familyPays
            if (!worstRoom || avoidable > worstRoom.avoidable) {
              const extraRent = (roomRate - limit) * days
              worstRoom = { crash, safe, avoidable, extraRent, perRupee: avoidable / extraRent }
            }
          }
        }
      }
    }
  }
  const fallback = worstShare ?? waitingOnly
  if (!fallback) throw new Error('no profile matched')
  return { searched, worstShare: fallback, worstRoom, zones: [...byRule.values()].sort((a, b) => b.amount - a.amount) }
}

/** Family share at each room rate, everything else fixed. Uses the facts given, so the curve is one honest world. */
export function roomLadder(p: Policy, s: Stay, f: Facts, rates: Paise[]): { rate: Paise; result: Result }[] {
  return rates.map((rate) => ({ rate, result: evaluate(p, { ...s, roomRate: rate }, f, DEFAULT_READINGS) }))
}
