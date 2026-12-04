// Hand-worked scenarios, plus a differential test against an independent Python implementation.
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { CATS, CONDITIONS, DEFAULT_READINGS, POLICIES, evaluate, policyById, rupees, type Condition, type Facts, type Readings, type Stay } from '../packages/engine/src/index.ts'

interface Scenario { name: string; policy: string; si: number; bill: string; family: number; working: string; months?: number; condition?: Condition; ped?: boolean; differentialBilling?: boolean; inNetwork?: boolean; zone?: string; readings?: Partial<Readings> }
interface Bill { roomRate: number; roomDays: number; icuRate: number; icuDays: number; items: Record<string, number> }
const spec = JSON.parse(readFileSync('bench/scenarios.json', 'utf8')) as { bills: Record<string, Bill>; scenarios: Scenario[] }

const rows = spec.scenarios.map((x) => {
  const b = spec.bills[x.bill]!
  const s: Stay = {
    sumInsured: rupees(x.si), bonus: 0, used: 0, monthsCovered: x.months ?? 60, condition: x.condition ?? 'general', ped: null, differentialBilling: null, inNetwork: null, zone: null,
    roomRate: rupees(b.roomRate), roomDays: b.roomDays, icuRate: rupees(b.icuRate), icuDays: b.icuDays,
    items: Object.fromEntries(Object.entries(b.items).map(([k, v]) => [k, rupees(v)])),
  }
  const f: Facts = { ped: x.ped ?? false, differentialBilling: x.differentialBilling ?? true, inNetwork: x.inNetwork ?? true, zone: x.zone ?? null }
  const got = evaluate(policyById(x.policy)!, s, f, { ...DEFAULT_READINGS, ...x.readings }).familyPays
  return { name: x.name, policy: x.policy, expected: rupees(x.family), got, ok: got === rupees(x.family), working: x.working }
})

// A fixed seed, so any failure can be replayed.
let seed = 20261202
const rnd = (n: number): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return Math.floor((seed / 2 ** 32) * n)
}
const pick = <T>(a: readonly T[]): T => a[rnd(a.length)]!
const N = 20000
const cases = Array.from({ length: N }, () => {
  const p = pick(POLICIES)
  const s: Stay = {
    sumInsured: pick(p.siOptions), bonus: rnd(3) ? 0 : rnd(20_000_000), used: rnd(3) ? 0 : rnd(40_000_000), monthsCovered: rnd(60), condition: pick(CONDITIONS),
    ped: null, differentialBilling: null, inNetwork: null, zone: null, roomRate: rnd(2_000_000), roomDays: rnd(12), icuRate: rnd(3_000_000), icuDays: rnd(2) ? 0 : rnd(6),
    items: Object.fromEntries(CATS.map((c) => [c, rnd(3) ? rnd(20_000_000) : 0])),
  }
  const f: Facts = { ped: rnd(4) === 0, differentialBilling: rnd(2) === 0, inNetwork: rnd(2) === 0, zone: p.zoneCopay ? pick(p.zoneCopay.options).id : null }
  const r: Readings = {
    ratioBasis: pick(['room', 'roomAndNursing'] as const), consumables: pick(['separate', 'medicine'] as const),
    mixedStay: pick(['lower', 'weighted'] as const), copayOrder: pick(['capFirst', 'copayFirst'] as const),
  }
  return { p, s, f, r }
})
const input = JSON.stringify({ policies: POLICIES, cases: cases.map((c) => ({ p: c.p.id, s: c.s, f: c.f, r: c.r })) })
const py = process.env['PYTHON'] ?? (process.platform === 'win32' ? 'py' : 'python3')
const run = spawnSync(py, ['-I', 'bench/oracle.py'], { input, encoding: 'utf8', maxBuffer: 1 << 28 })
let differential: { cases: number; mismatches: number } | null = null
if (run.status === 0) {
  const want = JSON.parse(run.stdout) as number[]
  const bad = cases.map((c, i) => ({ c, got: evaluate(c.p, c.s, c.f, c.r).familyPays, want: want[i]! })).filter((x) => x.got !== x.want)
  if (bad[0]) console.log(JSON.stringify({ policy: bad[0].c.p.id, s: bad[0].c.s, f: bad[0].c.f, r: bad[0].c.r, got: bad[0].got, want: bad[0].want }))
  differential = { cases: N, mismatches: bad.length }
} else {
  console.log('Python check did not run:', run.error?.message ?? run.stderr)
}

console.table(rows.map((r) => ({ scenario: r.name, expected: r.expected / 100, got: r.got / 100, ok: r.ok })))
console.log(`${rows.filter((r) => r.ok).length} of ${rows.length} hand-worked scenarios match. Differential:`, differential)
writeFileSync('bench/results.json', JSON.stringify({ expertReviewed: false, scenarios: rows, differential }, null, 2) + '\n')
if (rows.some((r) => !r.ok) || !differential || differential.mismatches) process.exitCode = 1
