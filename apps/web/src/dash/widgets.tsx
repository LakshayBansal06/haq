import { useDeferredValue, useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { inr, plan, rupees, type Condition, type FactKey, type Line, type Plan, type Policy, type Result, type Stay } from '@haq/engine'
import quotes from '../../../../bench/quotes.json'
import { CrashField } from '../field/CrashField.tsx'
import { buildCloud } from '../field/cloud.ts'
import type { Key } from '../i18n.ts'
import { Ladder } from '../pages/Plan.tsx'
import { useApp, useWords } from '../state.tsx'
import { Clause, Ledger, PolicyPicker, Select, Strip, StripKey, Tri, biggest, roomLimit, short } from '../ui.tsx'

export interface Desk { policy: Policy; stay: Stay; plan: Plan; set: (o: Partial<Stay>) => void }

const useRange = () => {
  const { t } = useWords()
  return (a: number, b: number) => (a === b ? inr(a) : t('plan.between', { a: inr(a), b: inr(b) }))
}

function Pays({ plan: r }: Desk) {
  const { t } = useWords()
  const range = useRange()
  const lo = r.low.result.familyPays
  const hi = r.high.result.familyPays
  const bill = r.high.result.billed
  return (
    <div className="w-pays">
      <p className="w-big">{range(lo, hi)}</p>
      <Strip bill={bill} low={lo} high={hi} />
      <StripKey open={lo !== hi} />
      <p>{t('plan.ofbill', { bill: inr(bill) })}. {lo === hi ? t('plan.insurer', { a: inr(bill - lo) }) : t('plan.insurer2', { a: inr(bill - hi), b: inr(bill - lo) })}</p>
      {r.high.result.totals.waiting ? <p className="warn">{t('plan.refused')}</p> : null}
    </div>
  )
}

function Controls({ policy, stay, set }: Desk) {
  const { t } = useWords()
  const CONDS: Condition[] = ['general', 'accident', 'cataract', 'hernia', 'gallstones', 'kidneyStones', 'hysterectomy', 'jointReplacement', 'cardiac', 'spine']
  return (
    <div className="w-controls">
      <PolicyPicker />
      <Select label={t('f.si')} value={String(stay.sumInsured)} onChange={(v) => set({ sumInsured: Number(v) })} options={policy.siOptions.map((s) => ({ value: String(s), label: inr(s) }))} />
      <Select<Condition> label={t('f.condition')} value={stay.condition} onChange={(v) => set({ condition: v })} options={CONDS.map((c) => ({ value: c, label: t(`cond.${c}` as Key) }))} />
      <label className="slide"><span>{t('f.roomRate')}: <b>{inr(stay.roomRate)}</b></span><input type="range" min={1000} max={25000} step={500} value={stay.roomRate / 100} aria-valuetext={inr(stay.roomRate)} onChange={(e) => set({ roomRate: rupees(Number(e.target.value)) })} /></label>
      <label className="slide"><span>{t('f.roomDays')}: <b>{stay.roomDays}</b></span><input type="range" min={1} max={20} value={stay.roomDays} onChange={(e) => set({ roomDays: Number(e.target.value) })} /></label>
      <label className="slide"><span>{t('f.months')}: <b>{stay.monthsCovered}</b></span><input type="range" min={0} max={72} value={Math.min(72, stay.monthsCovered)} onChange={(e) => set({ monthsCovered: Number(e.target.value) })} /></label>
      {policy.proportionate?.differentialExempt && <Tri label={t('f.differentialBilling')} value={stay.differentialBilling} onChange={(v) => set({ differentialBilling: v })} />}
    </div>
  )
}

function Ask({ policy, plan: r }: Desk) {
  const { t } = useWords()
  const range = useRange()
  const top = r.questions.find((q) => q.saves > 0)
  if (!top) return <p>{t('plan.q.none')}</p>
  const answer = (key: FactKey, v: unknown) => key === 'zone' ? (policy.zoneCopay?.options.find((o) => o.id === v)?.label ?? '') : t(`ans.${key}.${String(v)}` as Key)
  return (
    <div className="w-ask">
      <blockquote className="say">{t(`ask.${top.key}` as Key)}</blockquote>
      <p className="small">{t('plan.q.saves', { x: inr(top.saves) })}</p>
      <ul>{top.answers.map((a) => <li key={String(a.value)}>{t('plan.q.answer', { a: answer(top.key, a.value), range: range(a.low, a.high) })}</li>)}</ul>
    </div>
  )
}

function Rooms({ policy, stay, set }: Desk) {
  return <Ladder policy={policy} stay={stay} onPick={(rate) => set({ roomRate: rate })} />
}

function LedgerTile({ policy, plan: r }: Desk) {
  return <Ledger policy={policy} result={r.high.result} />
}

/** Where every rupee goes: one band per bill line, its thickness the rupees, split between the two who pay. */
function River({ plan: r }: Desk) {
  const { t } = useWords()
  const res: Result = r.high.result
  const W = 600
  const H = 320
  const gap = 8
  const scale = (H - gap * Math.max(0, res.lines.length - 1)) / Math.max(1, res.billed)
  const afterCut = res.after.reduce((n, c) => n + c.amount, 0)
  const linePaid = res.lines.reduce((n, l) => n + l.payable, 0)
  const split = H * 0.16
  const k2 = (H - split) / Math.max(1, res.billed)
  let y = 0
  let yi = 0
  let yf = res.insurerPays * k2 + split
  const bands: { key: Line['key']; d: string; who: 'paid' | 'cut'; i: number }[] = []
  const band = (a0: number, a1: number, b0: number, b1: number) => `M0 ${a0} C ${W * 0.5} ${a0} ${W * 0.5} ${b0} ${W} ${b0} L ${W} ${b1} C ${W * 0.5} ${b1} ${W * 0.5} ${a1} 0 ${a1} Z`
  const starts: { key: Line['key']; y: number; h: number; billed: number }[] = []
  res.lines.forEach((l, i) => {
    // co-payment and caps come off every line in proportion to what was still payable
    const share = linePaid ? (l.payable / linePaid) * afterCut : 0
    const paid = l.payable - share
    const cut = l.billed - paid
    starts.push({ key: l.key, y, h: l.billed * scale, billed: l.billed })
    if (paid > 0) { bands.push({ key: l.key, who: 'paid', i, d: band(y, y + paid * scale, yi, yi + paid * k2) }); yi += paid * k2 }
    if (cut > 0) { bands.push({ key: l.key, who: 'cut', i, d: band(y + paid * scale, y + l.billed * scale, yf, yf + cut * k2) }); yf += cut * k2 }
    y += l.billed * scale + gap
  })
  return (
    <div className="river" role="img" aria-label={t('dash.river.label', { bill: inr(res.billed), a: inr(res.insurerPays), b: inr(res.familyPays) })}>
      <ul className="river-in" aria-hidden="true">{starts.filter((s) => s.h / H > 0.085).map((s) => <li key={s.key} style={{ top: `${((s.y + s.h / 2) / H) * 100}%` }}><span>{t(`line.${s.key}` as Key)}</span> <b>{inr(s.billed)}</b></li>)}</ul>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {bands.map((b) => <path key={b.key + b.who} className={b.who} d={b.d} style={{ '--i': b.i } as React.CSSProperties} />)}
      </svg>
      <div className="river-out" aria-hidden="true">
        <p className="o-paid" style={{ top: 0, height: `${((res.insurerPays * k2) / H) * 100}%` }}><span>{t('paid')}</span><b>{inr(res.insurerPays)}</b></p>
        <p className="o-cut" style={{ bottom: 0, height: `${((res.familyPays * k2) / H) * 100}%` }}><span>{t('cut')}</span><b>{inr(res.familyPays)}</b></p>
      </div>
    </div>
  )
}

function useCrash({ policy, stay }: Desk) {
  const now = useMemo(() => ({ policy, cover: { sumInsured: stay.sumInsured, monthsCovered: stay.monthsCovered } }), [policy, stay.sumInsured, stay.monthsCovered])
  const { policy: p, cover } = useDeferredValue(now)
  return { policy: p, cover, ...useMemo(() => buildCloud(p, cover), [p, cover]) }
}

function Multiplier(d: Desk) {
  const { t } = useWords()
  const { report, policy, cover } = useCrash(d)
  const w = report.worstRoom
  return (
    <div className="w-mult">
      <p className="w-big">{w && w.perRupee > 1.005 ? `₹${w.perRupee.toFixed(2)}` : '₹1'}</p>
      <p>{w && w.perRupee > 1.005 ? t('dash.mult') : t('crash.nomult')}</p>
      {w && <p className="small">{t('crash.multsub', { profile: t(`prof.${w.crash.profile}` as Key), days: w.crash.stay.roomDays, rate: inr(w.crash.stay.roomRate), limit: inr(roomLimit(policy, cover.sumInsured)!), rent: inr(w.extraRent), loss: inr(w.avoidable) })}</p>}
      <p className="small">{t('crash.searched', { n: report.searched.toLocaleString('en-IN') })}. {t('crash.bound')}</p>
    </div>
  )
}

function Field(d: Desk) {
  const nav = useNavigate()
  const { setStay } = useApp()
  const { policy, cover, cloud } = useCrash(d)
  return <CrashField compact policy={policy} cloud={cloud} cover={cover} onOpen={(c) => { setStay({ ...c.stay, ...c.facts }); void nav('/plan') }} />
}

function Zones(d: Desk) {
  const { t } = useWords()
  const { report, policy } = useCrash(d)
  return (
    <ol className="w-zones">
      {report.zones.slice(0, 5).map((z) => {
        const cite = [...z.worst.result.lines.flatMap((l) => l.cuts), ...z.worst.result.after].find((c) => c.rule === z.rule)?.cite
        return (
          <li key={z.rule}>
            <p><span>{t(`rule.${z.rule}` as Key)}</span><b>{inr(z.amount)}</b></p>
            <span className="tear" aria-hidden="true"><i className="cut" style={{ transform: `translateX(${(z.amount / report.zones[0]!.amount) * 100 - 100}%)` }} /></span>
            {cite && <Clause policy={policy} cite={cite} />}
          </li>
        )
      })}
    </ol>
  )
}

function CompareTile({ stay }: Desk) {
  const { t, policies } = useApp()
  const range = useRange()
  const rows = useMemo(() => policies.map((p) => ({ p, r: plan(p, { ...stay, zone: null }) })), [policies, stay])
  return (
    <div className="w-compare">
      <ul>
        {rows.map(({ p, r }) => {
          const lo = r.low.result.familyPays
          const hi = r.high.result.familyPays
          const rule = biggest(r.high.result)
          return (
            <li key={p.id}>
              <p><span>{short(p)}</span><b>{range(lo, hi)}</b></p>
              <Strip bill={r.high.result.billed} low={lo} high={hi} />
              <p className="small">{t('cmp.main')}: {rule ? t(`rule.${rule}` as Key) : t('cmp.none')}</p>
            </li>
          )
        })}
      </ul>
      <p className="small">{t('dash.norank')} <Link to="/compare">{t('nav.compare')}</Link></p>
    </div>
  )
}

function Readings({ plan: r }: Desk) {
  const { t } = useWords()
  const range = useRange()
  if (!r.readings.length) return <p>{t('plan.read.none')}</p>
  return (
    <ul className="readings">
      {r.readings.map((x) => (
        <li key={x.key}>
          <h3>{t(`rd.${x.key}` as Key)}</h3>
          <p className="small">{t('plan.read.gap', { x: inr(x.gap) })}</p>
          <dl>{x.values.map((v) => <div key={v.value}><dt>{t(`rv.${v.value}` as Key)}</dt><dd>{range(v.low, v.high)}</dd></div>)}</dl>
        </li>
      ))}
    </ul>
  )
}

function Waiting({ policy, stay }: Desk) {
  const { t } = useWords()
  const w = policy.waiting
  const rows: { label: string; need: number; cite: string }[] = [
    { label: t('wait.initial'), need: Math.ceil(w.initialDays / 30), cite: w.initialCite },
    { label: t('wait.ped'), need: w.pedMonths, cite: w.pedCite },
  ]
  const s = w.specific[stay.condition]
  if (s !== undefined) rows.push({ label: t(`cond.${stay.condition}` as Key), need: s, cite: w.specificCite })
  return (
    <ul className="w-wait">
      {rows.map((r) => {
        const left = Math.max(0, r.need - stay.monthsCovered)
        return (
          <li key={r.label}>
            <p><span>{r.label}</span><b>{left ? t('wait.left', { n: left }) : t('wait.done')}</b></p>
            <span className="bar" aria-hidden="true"><i style={{ transform: `translateX(${r.need ? Math.min(1, stay.monthsCovered / r.need) * 100 - 100 : 0}%)` }} /></span>
            <Clause policy={policy} cite={r.cite} />
          </li>
        )
      })}
    </ul>
  )
}

function ProofTile() {
  const { t } = useWords()
  const matched = quotes.results.reduce((n, r) => n + r.quotes - r.missing.length, 0)
  return (
    <div className="w-proof">
      <p className="w-big">{matched}</p>
      <p>{t('proof.quotes', { n: matched })}</p>
      <p className="small">{t('proof.expert')}. {t('proof.real')}.</p>
      <Link to="/proof">{t('home.honest.a')}</Link>
    </div>
  )
}

export const WIDGETS: Record<string, { title: Key; view: (d: Desk) => React.ReactNode }> = {
  pays: { title: 'dash.w.pays', view: (d) => <Pays {...d} /> },
  ask: { title: 'plan.q', view: (d) => <Ask {...d} /> },
  controls: { title: 'dash.w.controls', view: (d) => <Controls {...d} /> },
  rooms: { title: 'plan.ladder', view: (d) => <Rooms {...d} /> },
  river: { title: 'dash.w.river', view: (d) => <River {...d} /> },
  ledger: { title: 'plan.lines', view: (d) => <LedgerTile {...d} /> },
  multiplier: { title: 'dash.w.mult', view: (d) => <Multiplier {...d} /> },
  field: { title: 'crash.field', view: (d) => <Field {...d} /> },
  zones: { title: 'crash.zones', view: (d) => <Zones {...d} /> },
  compare: { title: 'nav.compare', view: (d) => <CompareTile {...d} /> },
  readings: { title: 'plan.read', view: (d) => <Readings {...d} /> },
  waiting: { title: 'dash.w.wait', view: (d) => <Waiting {...d} /> },
  proof: { title: 'nav.proof', view: () => <ProofTile /> },
}

