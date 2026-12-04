import { applyRatio, lowerOf, ONE, pct, ratioOf, weighted, type Paise, type Ratio } from './money.ts'
import type { Cat, Cut, Facts, Line, Policy, Readings, Result, Rule, Stay } from './types.ts'

export const DEFAULT_READINGS: Readings = { ratioBasis: 'room', consumables: 'separate', mixedStay: 'lower', copayOrder: 'capFirst' }

export function perDayLimit(l: Policy['room'], sumInsured: Paise): Paise | null {
  if (!l) return null
  return Math.min(l.pctSI === null ? Infinity : pct(sumInsured, l.pctSI), l.cap ?? Infinity)
}

function waitingCite(p: Policy, s: Stay, f: Facts): string | null {
  const w = p.waiting
  const accident = s.condition === 'accident'
  if (!accident && s.monthsCovered * 30 < w.initialDays) return w.initialCite
  if (f.ped && s.monthsCovered < w.pedMonths) return w.pedCite
  const months = w.specific[s.condition]
  if (months !== undefined && s.monthsCovered < months && !(accident && w.specificAccidentExempt)) return w.specificCite
  return null
}

function deductionRatio(p: Policy, s: Stay, f: Facts, r: Readings, roomLimit: Paise | null, icuLimit: Paise | null): Ratio {
  const pr = p.proportionate
  if (!pr || (pr.differentialExempt && !f.differentialBilling)) return ONE
  let room = ONE
  if (roomLimit !== null && s.roomDays > 0) {
    // Totals are compared, not per-day rates, so nothing is rounded before the one rounding step.
    const actual = s.roomRate * s.roomDays + (r.ratioBasis === 'roomAndNursing' ? (s.items.nursing ?? 0) : 0)
    room = ratioOf(roomLimit * s.roomDays, actual)
  }
  const icu = pr.icuTriggers && icuLimit !== null && s.icuDays > 0 ? ratioOf(icuLimit, s.icuRate) : ONE
  if (s.icuDays === 0) return room
  if (s.roomDays === 0) return icu
  return r.mixedStay === 'lower' ? lowerOf(room, icu) : weighted(room, s.roomDays, icu, s.icuDays)
}

function isShielded(p: Policy, c: Cat, r: Readings): boolean {
  if (c === 'ambulance' || c === 'nonMedical' || c === 'medicines' || !p.proportionate) return true
  if (p.proportionate.scope === 'associated') return c === 'consumables' || c === 'implants' || c === 'diagnostics'
  return c === 'consumables' && r.consumables === 'medicine'
}

/** Pure and total: the same inputs always give the same paise. No language model is involved. */
export function evaluate(p: Policy, s: Stay, f: Facts, r: Readings = DEFAULT_READINGS): Result {
  const lines: Line[] = []
  const add = (key: Line['key'], billed: Paise): Line => {
    const l: Line = { key, billed, payable: billed, cuts: [] }
    lines.push(l)
    return l
  }
  const cut = (l: Line, rule: Rule, amount: Paise, cite: string | null) => {
    if (amount <= 0) return
    l.payable -= amount
    l.cuts.push({ rule, amount, cite })
  }

  const roomLimit = perDayLimit(p.room, s.sumInsured)
  const icuLimit = perDayLimit(p.icu, s.sumInsured)
  const ratio = deductionRatio(p, s, f, r, roomLimit, icuLimit)

  // Every wording encoded so far folds nursing into the room limit.
  const roomBilled = s.roomRate * s.roomDays + (s.items.nursing ?? 0)
  if (roomBilled > 0) {
    const l = add('room', roomBilled)
    if (p.room && roomLimit !== null && s.roomDays > 0) cut(l, 'room', roomBilled - roomLimit * s.roomDays, p.room.cite)
  }
  const icuBilled = s.icuRate * s.icuDays
  if (icuBilled > 0) {
    const l = add('icu', icuBilled)
    if (p.icu && icuLimit !== null) cut(l, 'icu', icuBilled - icuLimit * s.icuDays, p.icu.cite)
  }
  for (const [key, billed] of Object.entries(s.items) as [Cat, Paise][]) {
    if (key === 'nursing' || !billed) continue
    const l = add(key, billed)
    if (key === 'nonMedical') {
      if (p.nonMedical) cut(l, 'nonMedical', billed, p.nonMedical.cite)
    } else if (key === 'ambulance') {
      if (p.ambulance) {
        const a = p.ambulance
        const cap = Math.min(a.cap ?? Infinity, a.pctSI === null ? Infinity : pct(s.sumInsured, a.pctSI))
        cut(l, 'ambulance', billed - cap, a.cite)
      }
    } else if (p.proportionate && !isShielded(p, key, r)) {
      cut(l, 'proportionate', billed - applyRatio(billed, ratio), p.proportionate.cite)
    }
  }

  const billed = lines.reduce((t, l) => t + l.billed, 0)
  const blocked = waitingCite(p, s, f)
  if (blocked) {
    for (const l of lines) {
      l.cuts = []
      l.payable = l.billed
      cut(l, 'waiting', l.billed, blocked)
    }
  }

  const after: Cut[] = []
  let due = lines.reduce((t, l) => t + l.payable, 0)
  const take = (rule: Rule, amount: Paise, cite: string | null) => {
    if (amount <= 0) return
    due -= amount
    after.push({ rule, amount, cite })
  }

  if (!blocked) {
    const hasSublimit = s.condition === 'cataract' && p.cataract !== null
    if (hasSublimit && p.cataract) take('sublimit', due - Math.min(pct(s.sumInsured, p.cataract.pctSI), p.cataract.cap), p.cataract.cite)

    const available = Math.max(0, s.sumInsured + s.bonus - s.used)
    const cap = () => take('cap', due - available, null)
    const copays = () => {
      const base = due // each co-payment is a share of the same admissible amount
      if (p.copay) take('copay', Math.min(due, pct(base, p.copay.pct)), p.copay.cite)
      const zc = p.zoneCopay
      if (zc && !(zc.skipAccident && s.condition === 'accident') && !(zc.skipSublimit && hasSublimit)) {
        const option = zc.options.find((o) => o.id === f.zone)
        if (option) take('zoneCopay', Math.min(due, pct(base, option.pct)), zc.cite)
      }
      if (p.nonNetworkCopay && !f.inNetwork) take('nonNetwork', Math.min(due, pct(base, p.nonNetworkCopay.pct)), p.nonNetworkCopay.cite)
    }
    if (r.copayOrder === 'capFirst') { cap(); copays() } else { copays(); cap() }
  }

  const totals: Result['totals'] = {}
  for (const c of [...lines.flatMap((l) => l.cuts), ...after]) totals[c.rule] = (totals[c.rule] ?? 0) + c.amount
  return {
    billed,
    insurerPays: due,
    familyPays: billed - due,
    lines,
    after,
    totals,
    ratio: Number((ratio.n * 1_000_000n) / ratio.d) / 1_000_000,
  }
}
