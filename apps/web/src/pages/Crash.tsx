import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowUpRight } from 'lucide-react'
import { inr, type Crash as CrashRun } from '@haq/engine'
import { CrashField } from '../field/CrashField.tsx'
import { buildCloud, crashAt } from '../field/cloud.ts'
import type { Key } from '../i18n.ts'
import { useApp } from '../state.tsx'
import { Carried, Clause, Ledger, NumberField, PolicyPicker, Select, roomLimit, useTitle } from '../ui.tsx'

export default function Crash() {
  const { t, policy: chosen, setStay } = useApp()
  const nav = useNavigate()
  useTitle(t('crash.h'))
  const pickSI = () => (chosen.siOptions.includes(50_000_000) ? 50_000_000 : chosen.siOptions[0]!)
  const [si, setSI] = useState(pickSI)
  const [months, setMonths] = useState(60)
  const fit = chosen.siOptions.includes(si) ? si : pickSI()
  useEffect(() => { if (fit !== si) setSI(fit) }, [fit, si])

  // The controls answer at once; the search follows on the next frame.
  const now = useMemo(() => ({ policy: chosen, cover: { sumInsured: fit, monthsCovered: months } }), [chosen, fit, months])
  const { policy, cover } = useDeferredValue(now)
  const { report: r, cloud, ranked, spread } = useMemo(() => buildCloud(policy, cover), [policy, cover])
  const pct = (x: number) => `${Math.round(x * 100)}%`

  const n = r.searched.toLocaleString('en-IN')
  const prof = (c: CrashRun) => t(`prof.${c.profile}` as Key)
  const open = (c: CrashRun) => {
    setStay({ ...c.stay, ...c.facts })
    void nav('/plan')
  }
  const w = r.worstRoom
  const worst = r.worstShare
  const share = `${Math.round((worst.result.familyPays / Math.max(1, worst.result.billed)) * 100)}%`

  return (
    <div className="crash">
      <div className="bench">
        <div className="wrap">
          <h1>{t('crash.h')}</h1>
          <p className="lead">{t('crash.p')}</p>
          <form className="controls" onSubmit={(e) => e.preventDefault()}>
            <PolicyPicker />
            <Select label={t('f.si')} value={String(fit)} onChange={(v) => setSI(Number(v))} options={chosen.siOptions.map((s) => ({ value: String(s), label: inr(s) }))} />
            <NumberField label={t('f.months')} value={months} max={600} onChange={(v) => setMonths(Math.round(v ?? 0))} />
          </form>
          <dl className="figures">
            <div><dt>{t('crash.kpi.stays')}</dt><dd>{n}</dd></div>
            <div><dt>{t('crash.kpi.worst')}</dt><dd className="f-cut">{share}</dd></div>
            <div><dt>{t('crash.kpi.median')}</dt><dd>{pct(spread.median)}</dd></div>
            <div><dt>{t('crash.kpi.heavy')}</dt><dd>{spread.heavy.toLocaleString('en-IN')}</dd></div>
          </dl>
          <div className="rig">
            <section className="impact" aria-live="polite">
              <Carried><h2>{w && w.perRupee > 1.005 ? t('crash.mult', { x: `₹${w.perRupee.toFixed(2)}` }) : t('crash.nomult')}</h2></Carried>
              {w && <p>{t('crash.multsub', { profile: prof(w.crash), days: w.crash.stay.roomDays, rate: inr(w.crash.stay.roomRate), limit: inr(roomLimit(policy, cover.sumInsured)!), rent: inr(w.extraRent), loss: inr(w.avoidable) })}</p>}
              {w && <button className="btn haldi" onClick={() => open(w.crash)}>{t('crash.open')}</button>}
              <p className="small">{t('crash.searched', { n })}. {t('crash.bound')}</p>
            </section>
            <CrashField policy={policy} cloud={cloud} cover={cover} onOpen={open} />
          </div>
        </div>
      </div>

      <section className="page ranked">
        <h2>{t('crash.rank.h')}</h2>
        <p>{t('crash.rank.p')}</p>
        <ol>
          {ranked.map((x) => (
            <li key={x.profile}>
              <span className="rk-name">{t(`prof.${x.profile}` as Key)}</span>
              <span className="rk-bar" aria-hidden="true"><i className="cut" style={{ width: `${Math.max(1, x.share * 100)}%` }} /></span>
              <span className="rk-num"><b>{x.refused ? '100%' : pct(x.share)}</b><span>{x.refused ? t('crash.rank.refused') : t('crash.rank.of', { family: inr(x.family), bill: inr(x.bill) })}</span></span>
              <button className="icon" aria-label={t('crash.rank.open', { profile: t(`prof.${x.profile}` as Key) })} onClick={() => open(crashAt(policy, cloud, x.i, cover))}><ArrowUpRight size={18} aria-hidden="true" /></button>
            </li>
          ))}
        </ol>
      </section>

      <div className="page cols">
        <section className="tied">
          <h2>{t('crash.worst')}</h2>
          <p>{worst.result.totals.waiting ? t('crash.waiting') : t('crash.worstsub', { profile: prof(worst), share, bill: inr(worst.result.billed) })}</p>
          <Ledger policy={policy} result={worst.result} />
          <button className="btn" onClick={() => open(worst)}>{t('crash.open')}</button>
        </section>
        <section>
          <h2>{t('crash.zones')}</h2>
          <p>{t('crash.zonessub', { n })}</p>
          <ol className="zones">
            {r.zones.map((z) => {
              const cite = [...z.worst.result.lines.flatMap((l) => l.cuts), ...z.worst.result.after].find((c) => c.rule === z.rule)?.cite
              return (
                <li key={z.rule}>
                  <div className="zone-head"><h3>{t(`rule.${z.rule}` as Key)}</h3><strong>{inr(z.amount)}</strong></div>
                  <span className="tear" aria-hidden="true"><i className="cut" style={{ transform: `translateX(${(z.amount / r.zones[0]!.amount) * 100 - 100}%)` }} /></span>
                  <p>{t('crash.zone.in', { profile: prof(z.worst), rate: inr(z.worst.stay.roomRate), days: z.worst.stay.roomDays + z.worst.stay.icuDays })}</p>
                  {cite && <Clause policy={policy} cite={cite} />}
                </li>
              )
            })}
          </ol>
        </section>
      </div>
      <div className="page after-cols">
        {policy.notes.length > 0 && <ul className="notes">{policy.notes.map((x) => <li key={x} lang="en">{x}</li>)}</ul>}
        <Link className="btn line" to="/compare">{t('nav.compare')}</Link>
      </div>
    </div>
  )
}
