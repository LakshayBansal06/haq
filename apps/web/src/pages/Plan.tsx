import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Printer, Volume2 } from 'lucide-react'
import { CATS, CONDITIONS, inr, plan, rupees, type Cat, type Condition, type FactKey, type Plan as PlanResult, type Policy, type Stay } from '@haq/engine'
import type { Key } from '../i18n.ts'
import { ShareCard } from '../ShareCard.tsx'
import { api, fitStay, useApp, useWords } from '../state.tsx'
import { Carried, Ledger, NumberField, PolicyPicker, Select, Strip, StripKey, Tri, roomLimit, useTitle } from '../ui.tsx'

const MONEY_MAX = rupees(1_00_00_000)
const STEPS = [2000, 4000, 6000, 8000, 10000, 12000, 15000, 20000].map(rupees)

export function Ladder({ policy, stay: now, onPick }: { policy: Policy; stay: Stay; onPick: (rate: number) => void }) {
  const { t } = useWords()
  // ten estimates per keystroke: they follow a frame behind so typing never waits
  const stay = useDeferredValue(now)
  const limit = roomLimit(policy, stay.sumInsured)
  const rates = useMemo(() => {
    const set = new Set(STEPS)
    if (limit !== null) set.add(limit)
    if (stay.roomRate > 0) set.add(stay.roomRate)
    return [...set].sort((a, b) => a - b)
  }, [limit, stay.roomRate])
  const bars = useMemo(() => rates.map((rate) => ({ rate, pays: plan(policy, { ...stay, roomRate: rate }).high.result.familyPays })), [rates, policy, stay])
  const max = Math.max(1, ...bars.map((b) => b.pays))
  return (
    <ul className="ladder" style={{ '--n': bars.length } as React.CSSProperties}>
      {bars.map((b) => (
        // the typed rate keeps one slot, so typing updates that bar in place instead of replacing it
        <li key={STEPS.includes(b.rate) || b.rate === limit ? b.rate : 'you'} className={b.rate === limit ? 'at-limit' : ''} style={{ '--h': `${(b.pays / max) * 100}%` } as React.CSSProperties}>
          <button type="button" aria-pressed={b.rate === now.roomRate} onClick={() => onPick(b.rate)}>
            <span className="rate">{inr(b.rate)}{b.rate === limit && <em> {t('plan.limit')}</em>}</span>
            <span className="step" aria-hidden="true"><i className="cut" /></span>
            <span className="amt">{inr(b.pays)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export default function Plan() {
  const { t, policy, stay, setStay } = useApp()
  useTitle(t('plan.h'))
  useEffect(() => {
    const fitted = fitStay(policy, stay)
    if (JSON.stringify(fitted) !== JSON.stringify(stay)) setStay(fitted)
  }, [policy]) // eslint-disable-line
  useEffect(() => () => { if ('speechSynthesis' in window) speechSynthesis.cancel() }, [])

  const latest = useRef(stay)
  latest.current = stay
  const set = (o: Partial<Stay>) => setStay({ ...stay, ...o })
  const pickRoom = useCallback((rate: number) => setStay({ ...latest.current, roomRate: rate }), [setStay])
  // The form answers at once. The estimate follows from the deferred copy, and the panel under it is memoised, so a
  // keystroke only redraws the form. The panel then updates in one pass: a second, later pass would hold the
  // interaction open until it lands.
  const shown = useDeferredValue(stay)
  const r = useMemo(() => plan(policy, shown), [policy, shown])
  const lo = r.low.result.familyPays
  const hi = r.high.result.familyPays
  const bill = r.high.result.billed

  return (
    <div className="page plan">
      <h1>{t('plan.h')}</h1>
      <p className="lead">{t('plan.p')}</p>
      <div className="planner">
        <form onSubmit={(e) => e.preventDefault()}>
          <fieldset>
            <legend>{t('f.cover')}</legend>
            <PolicyPicker />
            <Select label={t('f.si')} value={String(stay.sumInsured)} onChange={(v) => set({ sumInsured: Number(v) })} options={policy.siOptions.map((s) => ({ value: String(s), label: inr(s) }))} />
            <NumberField label={t('f.months')} value={stay.monthsCovered} max={1200} onChange={(v) => set({ monthsCovered: Math.round(v ?? 0) })} />
            <NumberField label={t('f.bonus')} prefix="₹" unit={100} max={MONEY_MAX} value={stay.bonus} onChange={(v) => set({ bonus: v ?? 0 })} />
            <NumberField label={t('f.used')} prefix="₹" unit={100} max={MONEY_MAX} value={stay.used} onChange={(v) => set({ used: v ?? 0 })} />
          </fieldset>
          <fieldset>
            <legend>{t('f.stay')}</legend>
            <Select<Condition> label={t('f.condition')} value={stay.condition} onChange={(v) => set({ condition: v })} options={CONDITIONS.map((c) => ({ value: c, label: t(`cond.${c}` as Key) }))} />
            <NumberField label={t('f.roomRate')} prefix="₹" unit={100} max={rupees(1_000_000)} value={stay.roomRate} onChange={(v) => set({ roomRate: v ?? 0 })} />
            <NumberField label={t('f.roomDays')} value={stay.roomDays} max={120} onChange={(v) => set({ roomDays: Math.round(v ?? 0) })} />
            <NumberField label={t('f.icuRate')} prefix="₹" unit={100} max={rupees(1_000_000)} value={stay.icuRate} onChange={(v) => set({ icuRate: v ?? 0 })} />
            <NumberField label={t('f.icuDays')} value={stay.icuDays} max={120} onChange={(v) => set({ icuDays: Math.round(v ?? 0) })} />
          </fieldset>
          <fieldset>
            <legend>{t('f.bill')}</legend>
            <p className="hint wide">{t('f.sample')}</p>
            {CATS.map((c: Cat) => (
              <NumberField key={c} label={t(`line.${c}` as Key)} prefix="₹" unit={100} max={MONEY_MAX} value={stay.items[c] ?? 0} onChange={(v) => set({ items: { ...stay.items, [c]: v ?? 0 } })} />
            ))}
          </fieldset>
          <fieldset className="one">
            <legend>{t('f.facts')}</legend>
            {policy.proportionate?.differentialExempt && <Tri label={t('f.differentialBilling')} value={stay.differentialBilling} onChange={(v) => set({ differentialBilling: v })} />}
            <Tri label={t('f.ped')} value={stay.ped} onChange={(v) => set({ ped: v })} />
            {policy.nonNetworkCopay && <Tri label={t('f.inNetwork')} value={stay.inNetwork} onChange={(v) => set({ inNetwork: v })} />}
            {policy.zoneCopay && <Select label={t('f.zone')} value={stay.zone ?? ''} onChange={(v) => set({ zone: v || null })} options={[{ value: '', label: t('f.unknown') }, ...policy.zoneCopay.options.map((o) => ({ value: o.id, label: o.label }))]} />}
          </fieldset>
        </form>

        <div className="result" id="result" aria-busy={shown !== stay}>
          <Outcome policy={policy} stay={shown} r={r} onRoom={pickRoom} />
        </div>
      </div>
      {bill > 0 && <a className="peek" href="#result"><span>{t('cut')}</span><strong>{lo === hi ? inr(lo) : t('plan.between', { a: inr(lo), b: inr(hi) })}</strong></a>}
    </div>
  )
}

/** The estimate and everything built on it. Memoised: it renders only when the deferred stay or the policy changes. */
const Outcome = memo(function Outcome({ policy, stay, r, onRoom }: { policy: Policy; stay: Stay; r: PlanResult; onRoom: (rate: number) => void }) {
  const { t, lang } = useWords()
  const [view, setView] = useState<'high' | 'low'>('high')
  const [link, setLink] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => { setLink(null); setError(''); setCopied(false) }, [policy, stay])

  const lo = r.low.result.familyPays
  const hi = r.high.result.familyPays
  const bill = r.high.result.billed
  const result = r[view].result
  const range = (a: number, b: number) => (a === b ? inr(a) : t('plan.between', { a: inr(a), b: inr(b) }))
  const top = r.questions.find((q) => q.saves > 0)
  const answer = (key: FactKey, v: unknown) => key === 'zone' ? (policy.zoneCopay?.options.find((o) => o.id === v)?.label ?? '') : t(`ans.${key}.${String(v)}` as Key)

  const speak = () => {
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(`${t(lo === hi ? 'plan.exact' : 'plan.pays')}: ${range(lo, hi)}. ${top ? `${t('plan.q')}: ${t(`ask.${top.key}` as Key)}` : ''} ${t('disclaimer')}`)
    u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
    speechSynthesis.speak(u)
  }
  const save = async () => {
    setSaving(true)
    setError('')
    try {
      const { id, key } = await api<{ id: string; key: string }>('/reports', { method: 'POST', body: JSON.stringify({ policyId: policy.id, stay }) })
      try { localStorage.setItem(`haq.key.${id}`, key) } catch { /* without storage the report can be read but not edited */ }
      setLink(`${location.origin}/r/${id}`)
    } catch {
      setError(t('plan.savefail'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
        {bill === 0 ? <p className="empty">{t('plan.zero')}</p> : (
          <>
            <section className="answer" aria-live="polite">
              <h2>{t(lo === hi ? 'plan.exact' : 'plan.pays')}</h2>
              <Carried><p className="big">{range(lo, hi)}</p></Carried>
              <Strip bill={bill} low={lo} high={hi} />
              <StripKey open={lo !== hi} />
              <p>{t('plan.ofbill', { bill: inr(bill) })}. {lo === hi ? t('plan.insurer', { a: inr(bill - lo) }) : t('plan.insurer2', { a: inr(bill - hi), b: inr(bill - lo) })}</p>
              {result.totals.waiting ? <p className="warn">{t('plan.refused')}</p> : null}
              <p className="small">{t('plan.worlds', { n: r.worlds })}</p>
              <div className="actions">
                {'speechSynthesis' in window && <button className="btn line" onClick={speak}><Volume2 size={18} aria-hidden="true" />{t('plan.listen')}</button>}
                <button className="btn line" onClick={() => window.print()}><Printer size={18} aria-hidden="true" />{t('plan.print')}</button>
                <ShareCard policy={policy} stay={stay} />
              </div>
            </section>

            <section className="ask">
              <h2>{t('plan.q')}</h2>
              {top ? (
                <>
                  <blockquote className="say">{t(`ask.${top.key}` as Key)}</blockquote>
                  <p>{t('plan.q.saves', { x: inr(top.saves) })}</p>
                  <ul>{top.answers.map((a) => <li key={String(a.value)}>{t('plan.q.answer', { a: answer(top.key, a.value), range: range(a.low, a.high) })}</li>)}</ul>
                </>
              ) : <p>{t('plan.q.none')}</p>}
            </section>

            <section>
              <h2>{t('plan.ladder')}</h2>
              <p>{t('plan.ladder.sub')}</p>
              <Ladder policy={policy} stay={stay} onPick={onRoom} />
            </section>

            <section>
              <h2>{t('plan.read')}</h2>
              {r.readings.length === 0 ? <p>{t('plan.read.none')}</p> : (
                <ul className="readings">
                  {r.readings.map((x) => (
                    <li key={x.key}>
                      <h3>{t(`rd.${x.key}` as Key)}</h3>
                      <p>{t('plan.read.gap', { x: inr(x.gap) })}</p>
                      <dl>{x.values.map((v) => <div key={v.value}><dt>{t(`rv.${v.value}` as Key)}</dt><dd>{range(v.low, v.high)}</dd></div>)}</dl>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h2>{t('plan.lines')}</h2>
              {lo !== hi && (
                <div className="switch" role="group" aria-label={t('plan.lines')}>
                  <button aria-pressed={view === 'high'} onClick={() => setView('high')}>{t('plan.worst')}</button>
                  <button aria-pressed={view === 'low'} onClick={() => setView('low')}>{t('plan.best')}</button>
                </div>
              )}
              <Ledger policy={policy} result={result} />
              <h3>{t('plan.notmodelled')}</h3>
              <ul className="notes">{[...policy.notModelled, ...policy.notes].map((x) => <li key={x} lang="en">{x}</li>)}</ul>
            </section>

            <section className="save">
              {policy.id === 'uploaded' ? <p>{t('plan.noupload')}</p> : link ? (
                <p role="status">{t('plan.saved')} <a href={link}>{link}</a> <button className="btn line" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false))}><Copy size={16} aria-hidden="true" />{t(copied ? 'plan.copied' : 'plan.copy')}</button></p>
              ) : <button className="btn" disabled={saving} onClick={() => void save()}>{t('plan.save')}</button>}
              {error && <p role="alert" className="warn">{error}</p>}
            </section>
          </>
        )}
    </>
  )
})
