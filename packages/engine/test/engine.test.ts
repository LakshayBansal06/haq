import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  CATS, CONDITIONS, DEFAULT_READINGS, POLICIES, PolicySchema, applyRatio, crashTest, evaluate, normalise, plan, policyById,
  policyFromConfirmed, readPolicyText, rupees, worlds, type Cat, type Facts, type Policy, type Readings, type Stay,
} from '../src/index.ts'

const facts: Facts = { ped: false, differentialBilling: true, inNetwork: true, zone: 'same' }
const stay = (o: Partial<Stay> = {}): Stay => ({
  sumInsured: rupees(500000), bonus: 0, used: 0, monthsCovered: 60, condition: 'general', ped: false, differentialBilling: null,
  inNetwork: true, zone: 'same', roomRate: rupees(8000), roomDays: 4, icuRate: 0, icuDays: 0,
  items: { doctor: rupees(40000), ot: rupees(30000), medicines: rupees(20000), consumables: rupees(10000), implants: rupees(50000), diagnostics: rupees(15000), nonMedical: rupees(3000) },
  ...o,
})

const arbItems = fc.record(Object.fromEntries(CATS.map((c) => [c, fc.integer({ min: 0, max: 100_000_000 })])) as Record<Cat, fc.Arbitrary<number>>)
const arbStay: fc.Arbitrary<Stay> = fc.record({
  sumInsured: fc.integer({ min: 1, max: 1_000_000_000 }), bonus: fc.integer({ min: 0, max: 500_000_000 }), used: fc.integer({ min: 0, max: 500_000_000 }),
  monthsCovered: fc.integer({ min: 0, max: 120 }), condition: fc.constantFrom(...CONDITIONS), ped: fc.boolean(), differentialBilling: fc.boolean(),
  inNetwork: fc.boolean(), zone: fc.constantFrom('same', 'z2z1', '4-1'), roomRate: fc.integer({ min: 0, max: 5_000_000 }), roomDays: fc.integer({ min: 0, max: 40 }),
  icuRate: fc.integer({ min: 0, max: 8_000_000 }), icuDays: fc.integer({ min: 0, max: 20 }), items: arbItems,
})
const arbReadings: fc.Arbitrary<Readings> = fc.record({
  ratioBasis: fc.constantFrom<Readings['ratioBasis']>('room', 'roomAndNursing'),
  consumables: fc.constantFrom<Readings['consumables']>('separate', 'medicine'),
  mixedStay: fc.constantFrom<Readings['mixedStay']>('lower', 'weighted'),
  copayOrder: fc.constantFrom<Readings['copayOrder']>('capFirst', 'copayFirst'),
})
const arbPolicy = fc.constantFrom(...POLICIES)
const factsOf = (s: Stay): Facts => ({ ped: s.ped!, differentialBilling: s.differentialBilling!, inNetwork: s.inNetwork!, zone: s.zone })

describe('money', () => {
  it('rounds half up, exactly', () => {
    expect(applyRatio(1, { n: 1n, d: 2n })).toBe(1)
    expect(applyRatio(1, { n: 49n, d: 100n })).toBe(0)
    expect(applyRatio(2_000_000, { n: 5n, d: 7n })).toBe(1_428_571)
  })
  it('refuses nonsense', () => {
    expect(() => applyRatio(-1, { n: 1n, d: 1n })).toThrow()
    expect(() => applyRatio(1.5, { n: 1n, d: 1n })).toThrow()
    expect(() => applyRatio(1, { n: 1n, d: 0n })).toThrow()
  })
})

describe('invariants on random stays', () => {
  it('every rupee is either paid or cut, and every cut cites a clause', () => {
    fc.assert(fc.property(arbPolicy, arbStay, arbReadings, (p, s, r) => {
      const x = evaluate(p, s, factsOf(s), r)
      expect(x.insurerPays + x.familyPays).toBe(x.billed)
      expect(x.insurerPays).toBeGreaterThanOrEqual(0)
      expect(x.familyPays).toBeGreaterThanOrEqual(0)
      expect(x.insurerPays).toBeLessThanOrEqual(Math.max(0, s.sumInsured + s.bonus - s.used))
      for (const l of x.lines) {
        expect(l.payable).toBeGreaterThanOrEqual(0)
        expect(l.payable + l.cuts.reduce((t, c) => t + c.amount, 0)).toBe(l.billed)
      }
      expect(Object.values(x.totals).reduce((t, v) => t + v, 0)).toBe(x.familyPays)
      for (const c of [...x.lines.flatMap((l) => l.cuts), ...x.after]) if (c.rule !== 'cap') expect(p.clauses[c.cite!]).toBeDefined()
    }), { numRuns: 3000 })
  })
  it('a dearer room never lowers what the family pays', () => {
    fc.assert(fc.property(arbPolicy, arbStay, arbReadings, fc.integer({ min: 1, max: 2_000_000 }), (p, s, r, d) => {
      const before = evaluate(p, s, factsOf(s), r).familyPays
      expect(evaluate(p, { ...s, roomRate: s.roomRate + d }, factsOf(s), r).familyPays).toBeGreaterThanOrEqual(before)
    }), { numRuns: 1500 })
  })
  it('the planned range contains every reading, and no answer widens it', () => {
    fc.assert(fc.property(arbPolicy, arbStay, (p, s) => {
      const open: Stay = { ...s, ped: null, differentialBilling: null, inNetwork: null, zone: null }
      const r = plan(p, open)
      for (const w of worlds(p, open)) {
        expect(w.result.familyPays).toBeGreaterThanOrEqual(r.low.result.familyPays)
        expect(w.result.familyPays).toBeLessThanOrEqual(r.high.result.familyPays)
      }
      for (const q of r.questions) expect(q.saves).toBeGreaterThanOrEqual(0)
    }), { numRuns: 200 })
  })
})

describe('clauses', () => {
  const digit = policyById('arogya-digit')!
  const sbi = policyById('arogya-sbi')!
  it('same product name, different deduction', () => {
    expect(evaluate(digit, stay(), facts).familyPays).toBe(rupees(49187.5))
    expect(evaluate(sbi, stay(), facts).familyPays).toBe(rupees(75906.25))
  })
  it('a room at the limit triggers nothing', () => {
    expect(evaluate(digit, stay({ roomRate: rupees(5000) }), facts).ratio).toBe(1)
  })
  it('an accident skips the first thirty days but not a pre-existing exclusion', () => {
    const s = stay({ condition: 'accident', monthsCovered: 0 })
    expect(evaluate(digit, s, facts).totals.waiting).toBeUndefined()
    expect(evaluate(digit, s, { ...facts, ped: true }).totals.waiting).toBe(rupees(200000))
  })
  it('handles an empty bill and an exhausted sum insured', () => {
    const x = evaluate(digit, stay({ roomDays: 0, items: {} }), facts)
    expect([x.billed, x.familyPays, x.insurerPays]).toEqual([0, 0, 0])
    expect(evaluate(digit, stay({ used: rupees(500000) }), facts).insurerPays).toBe(0)
  })
  it('rejects a policy that cites a clause it does not quote', () => {
    const { room: _gone, ...clauses } = digit.clauses
    expect(PolicySchema.safeParse({ ...digit, clauses }).success).toBe(false)
  })
})

describe('the one question', () => {
  it('asks about room-wise billing when that is what moves the money', () => {
    const r = plan(policyById('arogya-digit')!, stay())
    expect(r.questions[0]?.key).toBe('differentialBilling')
    expect(r.questions[0]!.saves).toBeGreaterThan(0)
    expect(r.low.result.familyPays).toBe(rupees(24250))
    expect(r.high.result.familyPays).toBe(rupees(49187.5))
  })
  it('asks nothing when nothing is open', () => {
    expect(plan(policyById('arogya-sbi')!, stay()).questions).toEqual([])
  })
  it('puts a rupee value on an unclear word', () => {
    expect(plan(policyById('arogya-sbi')!, stay()).readings.find((x) => x.key === 'consumables')?.gap).toBe(rupees(3562.5))
  })
})

describe('crash test', () => {
  it.each(POLICIES.map((p) => [p.id, p] as [string, Policy]))('%s: nothing searched is worse than the reported worst', (_id, p) => {
    const r = crashTest(p, { sumInsured: p.siOptions.at(-1)!, monthsCovered: 60 })
    expect(r.searched).toBeGreaterThan(1000)
    const share = r.worstShare.result.familyPays / r.worstShare.result.billed
    for (const z of r.zones) if (!z.worst.result.totals.waiting) expect(z.worst.result.familyPays / z.worst.result.billed).toBeLessThanOrEqual(share + 1e-12)
    if (r.worstRoom) expect(r.worstRoom.avoidable).toBeGreaterThanOrEqual(r.worstRoom.extraRent - 1)
  })
  it('shows every searched stay to a visitor without changing the report', () => {
    const p = policyById('arogya-digit')!
    const o = { sumInsured: rupees(500000), monthsCovered: 60 }
    let seen = 0
    let worst = 0
    const visited = crashTest(p, { ...o, visit: (c) => { seen++; worst = Math.max(worst, c.result.familyPays / c.result.billed) } })
    expect(visited).toEqual(crashTest(p, o))
    expect(seen).toBe(visited.searched)
    expect(worst).toBe(visited.worstShare.result.familyPays / visited.worstShare.result.billed)
  })
  it('shows the hidden multiplier', () => {
    expect(crashTest(policyById('arogya-sbi')!, { sumInsured: rupees(500000), monthsCovered: 60 }).worstRoom!.perRupee).toBeGreaterThan(2)
  })
})

describe('policy reader', () => {
  const text = `Room Rent, Boarding, Nursing Expenses up to 2% of the sum insured subject to maximum of Rs.5000/- per day.
    Intensive Care Unit (ICU) expenses up to 5% of sum insured subject to maximum of Rs. 10,000/- per day.
    subject to a Co-payment of 5% applicable. Pre-Existing Diseases shall be excluded until the expiry of 36 months of continuous coverage.
    all other expenses incurred at the Hospital, with the exception of cost of medicines, shall be effected.`
  it('finds values and keeps the exact words', () => {
    const r = readPolicyText(text)
    expect([r.roomPct?.value, r.roomCap?.value, r.icuPct?.value, r.icuCap?.value, r.copay?.value, r.pedMonths?.value, r.proportionate?.value])
      .toEqual([2, rupees(5000), 5, rupees(10000), 5, 36, 'allExceptMedicines'])
    for (const f of [r.roomPct, r.icuPct, r.copay, r.pedMonths, r.proportionate]) expect(normalise(text)).toContain(f!.quote)
  })
  it('recognises a known wording by its UIN', () => {
    expect(readPolicyText('UIN: SBIHLIP20180V011920 text').known?.id).toBe('arogya-sbi')
  })
  it('finds nothing in an unrelated document', () => {
    const r = readPolicyText('A recipe for dal. Serve hot.')
    expect([r.roomPct, r.copay, r.proportionate, r.known]).toEqual([null, null, null, null])
  })
  it('marks values the person typed', () => {
    const p = policyFromConfirmed({ name: 'x', sumInsured: rupees(500000), roomPct: 1, roomCap: null, icuPct: null, icuCap: null, copay: 5, pedMonths: 36, proportionate: 'none', differentialExempt: false }, readPolicyText(text))
    expect(p.clauses.room!.quote).toContain('Entered by you')
    expect(p.clauses.copay!.quote).toContain('Co-payment of 5%')
    expect(evaluate(p, stay(), facts, DEFAULT_READINGS).billed).toBe(rupees(200000))
  })
})
