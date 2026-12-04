import { useMemo } from 'react'
import { Link } from 'react-router'
import { inr, plan } from '@haq/engine'
import type { Key } from '../i18n.ts'
import { useApp } from '../state.tsx'
import { Clause, biggest, short, useTitle } from '../ui.tsx'

const TICKS = [1, 0.75, 0.5, 0.25, 0]

export default function Compare() {
  const { t, policies, stay } = useApp()
  useTitle(t('cmp.h'))
  const rows = useMemo(() => policies.map((p) => ({ p, r: plan(p, { ...stay, zone: null }) })), [policies, stay])
  const bill = rows[0]!.r.high.result.billed
  const n = rows.length
  // every line of the bill, worst case under each wording; a line nobody was billed for is left out
  const keys = rows[0]!.r.high.result.lines.filter((l) => l.billed > 0).map((l) => l.key)
  const cutOn = (res: (typeof rows)[number]['r']['high']['result'], k: string) => { const l = res.lines.find((x) => x.key === k); return l ? l.billed - l.payable : 0 }
  const afterOf = (res: (typeof rows)[number]['r']['high']['result']) => res.familyPays - res.lines.reduce((s, l) => s + l.billed - l.payable, 0)
  return (
    <div className="page compare-page">
      <h1>{t('cmp.h')}</h1>
      <p className="lead">{t('cmp.p')}</p>
      <div className="bill-slip">
        <p><strong>{t('cmp.bill', { bill: inr(bill), rate: inr(stay.roomRate) })}</strong></p>
        <Link className="btn line" to="/plan">{t('cmp.edit')}</Link>
      </div>
      <div className="prism" style={{ '--n': n } as React.CSSProperties}>
        <svg className="rays" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {rows.map(({ p }, i) => <path key={p.id} pathLength={1} vectorEffect="non-scaling-stroke" d={`M 50 0 C 50 55, ${((i + 0.5) / n) * 100} 40, ${((i + 0.5) / n) * 100} 100`} />)}
        </svg>
        <p className="scale-note">{t('cmp.scale', { bill: inr(bill) })}</p>
        <ul className="compare">
          {rows.map(({ p, r }) => {
            const lo = r.low.result.familyPays
            const hi = r.high.result.familyPays
            const rule = biggest(r.high.result)
            const cite = rule && [...r.high.result.lines.flatMap((l) => l.cuts), ...r.high.result.after].find((c) => c.rule === rule)?.cite
            const pc = (v: number) => (v / Math.max(1, bill)) * 100
            return (
              <li key={p.id}>
                <h2>{short(p)}</h2>
                <span className="track" aria-hidden="true">
                  {TICKS.map((k) => <b key={k} style={{ bottom: `${k * 100}%`, '--at': `${k * 100}%` } as React.CSSProperties} />)}
                  <i className="maybe" style={{ '--to': `${pc(hi)}%` } as React.CSSProperties} />
                  <i className="cut" style={{ '--to': `${pc(lo)}%` } as React.CSSProperties} />
                </span>
                <p className="sum"><span>{t('cmp.range')}</span><strong>{lo === hi ? inr(lo) : t('plan.between', { a: inr(lo), b: inr(hi) })}</strong></p>
                <p className="reason">{t('cmp.main')}: <b>{rule ? t(`rule.${rule}` as Key) : t('cmp.none')}</b></p>
                {cite && <Clause policy={p} cite={cite} />}
              </li>
            )
          })}
        </ul>
        <div className="legend"><span><i className="sw cut" />{t('plan.sure')}</span><span><i className="sw maybe" />{t('plan.unsure')}</span></div>
      </div>
      <section className="matrix">
        <h2>{t('cmp.table.h')}</h2>
        <p>{t('cmp.table.p')}</p>
        <div className="scroll">
          <table className="plain mx">
            <thead>
              <tr><th scope="col">{t('cmp.table.line')}</th><th scope="col" className="num">{t('billed')}</th>{rows.map(({ p }) => <th key={p.id} scope="col" className="num">{short(p)}</th>)}</tr>
            </thead>
            <tbody>
              {keys.map((k) => {
                const billed = rows[0]!.r.high.result.lines.find((l) => l.key === k)!.billed
                const vals = rows.map(({ r }) => cutOn(r.high.result, k))
                const top = Math.max(...vals)
                const isWorst = (v: number) => v === top && v > 0 && vals.some((x) => x !== v)
                return (
                  <tr key={k}>
                    <th scope="row">{t(`line.${k}` as Key)}</th>
                    <td className="num">{inr(billed)}</td>
                    {vals.map((v, i) => <td key={rows[i]!.p.id} className={isWorst(v) ? 'num worst' : 'num'} style={{ '--a': billed ? v / billed : 0 } as React.CSSProperties}>{inr(v)}{isWorst(v) && <span className="vh"> ({t('cmp.table.worst')})</span>}</td>)}
                  </tr>
                )
              })}
              <tr>
                <th scope="row">{t('cmp.table.after')}</th>
                <td className="num">–</td>
                {rows.map(({ p, r }) => <td key={p.id} className="num">{inr(afterOf(r.high.result))}</td>)}
              </tr>
            </tbody>
            <tfoot>
              <tr><th scope="row">{t('cmp.table.total')}</th><td className="num">{inr(bill)}</td>{rows.map(({ p, r }) => <td key={p.id} className="num"><strong>{inr(r.high.result.familyPays)}</strong></td>)}</tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  )
}
