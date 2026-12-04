import { useEffect, useState } from 'react'
import { Check, ExternalLink } from 'lucide-react'
import { POLICIES, inr } from '@haq/engine'
import quotes from '../../../../bench/quotes.json'
import { api, useWords } from '../state.tsx'
import { short, useTitle } from '../ui.tsx'

interface Bench { scenarios: { name: string; got: number; expected: number; ok: boolean; working: string }[]; differential: { cases: number; mismatches: number } | null }
interface Accuracy { reported: number; insideRange: number; averageMiss: number }

export default function Proof() {
  const { t } = useWords()
  useTitle(t('proof.h'))
  const [bench, setBench] = useState<Bench | null>(null)
  const [acc, setAcc] = useState<Accuracy | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    Promise.all([api<Bench>('/bench'), api<Accuracy>('/accuracy')]).then(
      ([b, a]) => { if (live) { setBench(b); setAcc(a) } },
      () => { if (live) setFailed(true) },
    )
    return () => { live = false }
  }, [])

  const matched = quotes.results.reduce((n, r) => n + r.quotes - r.missing.length, 0)
  const checks: { ok: boolean; text: string }[] = []
  if (bench) {
    const ok = bench.scenarios.filter((s) => s.ok).length
    checks.push({ ok: ok === bench.scenarios.length, text: t('proof.hand', { a: ok, b: bench.scenarios.length }) })
    if (bench.differential) checks.push({ ok: bench.differential.mismatches === 0, text: t('proof.diff', { n: (bench.differential.cases - bench.differential.mismatches).toLocaleString('en-IN') }) })
  }
  checks.push({ ok: quotes.results.every((r) => r.missing.length === 0), text: t('proof.quotes', { n: matched }) })
  checks.push({ ok: false, text: t('proof.expert') })
  checks.push(acc && acc.reported > 0 ? { ok: true, text: t('proof.real2', { a: acc.insideRange, b: acc.reported, m: inr(acc.averageMiss) }) } : { ok: false, text: t('proof.real') })

  return (
    <div className="page proof">
      <h1>{t('proof.h')}</h1>
      <p className="lead">{t('proof.p')}</p>
      {failed && <p role="alert" className="warn">{t('proof.offline')}</p>}
      <ul className="checks">
        {checks.map((c, i) => (
          <li key={c.text} className={c.ok ? 'ok' : 'todo'} style={{ '--i': i } as React.CSSProperties}>
            <span className="seal" aria-hidden="true">{c.ok && <Check size={34} strokeWidth={2.5} />}</span>
            <span className="claim">{c.text}</span><em>{t(c.ok ? 'proof.done' : 'proof.todo')}</em>
          </li>
        ))}
      </ul>

      <section>
        <h2>{t('proof.law')}</h2>
        <p className="prose">{t('proof.lawp')}</p>
      </section>

      <section>
        <h2>{t('proof.sources')}</h2>
        <ul className="sources">
          {POLICIES.map((p) => (
            <li key={p.id}>
              <h3>{short(p)}</h3>
              <p lang="en">{p.uin} · {p.source.kind} · {p.source.read} · SHA-256 {p.source.sha256}…</p>
              <a href={p.source.url} target="_blank" rel="noreferrer noopener">{t('proof.open')}<ExternalLink size={15} aria-hidden="true" /></a>
            </li>
          ))}
        </ul>
      </section>

      {bench && (
        <section>
          <h2>{t('proof.scen')}</h2>
          <div className="scroll" tabIndex={0} role="region" aria-label={t('proof.scen')}>
            <table className="plain">
              <thead><tr><th scope="col">{t('proof.col.s')}</th><th scope="col">{t('proof.col.e')}</th><th scope="col">{t('proof.col.w')}</th></tr></thead>
              <tbody>{bench.scenarios.map((s) => <tr key={s.name} lang="en"><th scope="row">{s.name}</th><td>{inr(s.got)}</td><td>{s.working}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
