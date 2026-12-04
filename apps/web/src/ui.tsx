import { useEffect, useId, useLayoutEffect, useState, ViewTransition, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { inr, perDayLimit, type Policy, type Result } from '@haq/engine'
import type { Key } from './i18n.ts'
import { useApp, useWords } from './state.tsx'

export const short = (p: Policy) => `${p.insurer}, ${p.product}`

/** The headline number travels with the reader to the next screen. One per page. */
export const Carried = ({ children }: { children: ReactNode }) => <ViewTransition name="carried-number" share="carry" default="none">{children}</ViewTransition>

export function useTitle(title: string) {
  useEffect(() => { document.title = `${title} | Haq` }, [title])
}

export function Field({ label, children, hint }: { label: string; hint?: string; children: (id: string, hintId: string | undefined) => ReactNode }) {
  const id = useId()
  const hintId = hint ? `${id}-h` : undefined
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id, hintId)}
      {hint && <p className="hint" id={hintId}>{hint}</p>}
    </div>
  )
}

/** Whole-number input that keeps what the person typed until it is valid. Value is in `unit` steps (100 paise for money). */
export function NumberField({ label, value, onChange, unit = 1, max, prefix, hint, nullable = false }: {
  label: string; value: number | null; onChange: (v: number | null) => void; unit?: number; max: number; prefix?: string; hint?: string; nullable?: boolean
}) {
  const shown = value === null ? '' : String(value / unit)
  const [text, setText] = useState(shown)
  useLayoutEffect(() => { setText((old) => (old !== '' && Number(old) * unit === value ? old : shown)) }, [shown, unit, value])
  return (
    <Field label={label} {...(hint ? { hint } : {})}>
      {(id, hintId) => (
        <span className="input">
          {prefix && <span aria-hidden="true">{prefix}</span>}
          <input
            id={id} inputMode="decimal" value={text} aria-describedby={hintId} autoComplete="off"
            onChange={(e) => {
              const raw = e.target.value.replace(/[^\d.]/g, '')
              setText(raw)
              if (raw === '') return onChange(nullable ? null : 0)
              const n = Number(raw)
              if (Number.isFinite(n)) onChange(Math.min(max, unit === 1 ? n : Math.round(n * unit)))
            }}
            onBlur={() => setText(shown)}
          />
        </span>
      )}
    </Field>
  )
}

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <Field label={label}>
      {(id) => (
        <span className="input select">
          <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
            {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <ChevronDown size={18} aria-hidden="true" />
        </span>
      )}
    </Field>
  )
}

/** Yes / No / Don't know. */
export function Tri({ label, value, onChange }: { label: string; value: boolean | null; onChange: (v: boolean | null) => void }) {
  const { t } = useWords()
  const name = useId()
  return (
    <fieldset className="tri">
      <legend>{label}</legend>
      <div>
        {([[null, 'f.unknown'], [true, 'f.yes'], [false, 'f.no']] as [boolean | null, Key][]).map(([v, k]) => (
          <label key={k}>
            <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} />
            <span>{t(k)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function PolicyPicker() {
  const { t, policies, policy, setPolicyId } = useApp()
  return <ViewTransition name="carried-policy" share="carry" default="none"><div className="policy-pick"><Select label={t('f.policy')} value={policy.id} onChange={setPolicyId} options={policies.map((p) => ({ value: p.id, label: short(p) }))} /></div></ViewTransition>
}

export function Clause({ policy, cite, open = false }: { policy: Policy; cite: string; open?: boolean }) {
  const c = policy.clauses[cite]
  const { t } = useWords()
  if (!c) return null
  return (
    <details className="clause" open={open}>
      <summary>{t('clause')} {c.ref}<ChevronDown size={15} aria-hidden="true" /></summary>
      <blockquote lang="en">{c.quote}</blockquote>
    </details>
  )
}

/** The bill as a ledger: each row's bar is the billed amount, its hatched end is what the family carries. */
export function Ledger({ policy, result, clauses = true }: { policy: Policy; result: Result; clauses?: boolean }) {
  const { t } = useWords()
  const max = Math.max(1, ...result.lines.map((l) => l.billed))
  return (
    <div className="ledger">
      <div className="legend" aria-hidden="true">
        <span><i className="sw paid" />{t('paid')}</span>
        <span><i className="sw cut" />{t('cut')}</span>
      </div>
      <table>
        <thead>
          <tr><th scope="col"><span className="vh">{t('f.bill')}</span></th><th scope="col">{t('billed')}</th><th scope="col">{t('paid')}</th><th scope="col">{t('cut')}</th></tr>
        </thead>
        <tbody>
          {result.lines.map((l) => (
            <tr key={l.key}>
              <th scope="row">
                {t(`line.${l.key}` as Key)}
                <span className="flow" aria-hidden="true" style={{ width: `${Math.max(2, (l.billed / max) * 100)}%` }}>
                  <i className="cut" style={{ transform: `translateX(${(l.payable / Math.max(1, l.billed)) * 100}%)` }} />
                </span>
                {l.cuts.map((c) => (
                  <span className="why" key={c.rule}>
                    {t(`rule.${c.rule}` as Key)} −{inr(c.amount)}
                    {clauses && c.cite && <Clause policy={policy} cite={c.cite} />}
                  </span>
                ))}
              </th>
              <td>{inr(l.billed)}</td><td>{inr(l.payable)}</td><td>{l.billed > l.payable ? inr(l.billed - l.payable) : '–'}</td>
            </tr>
          ))}
          {result.after.map((c) => (
            <tr key={c.rule} className="after">
              <th scope="row">{t(`rule.${c.rule}` as Key)}{clauses && c.cite && <Clause policy={policy} cite={c.cite} />}</th>
              <td /><td>−{inr(c.amount)}</td><td>{inr(c.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><th scope="row">{t('total')}</th><td>{inr(result.billed)}</td><td>{inr(result.insurerPays)}</td><td>{inr(result.familyPays)}</td></tr>
        </tfoot>
      </table>
    </div>
  )
}

export const biggest = (r: Result) => {
  const top = Object.entries(r.totals).sort((a, b) => b[1] - a[1])[0]
  return top ? (top[0] as keyof Result['totals']) : null
}
export const roomLimit = (p: Policy, si: number) => perDayLimit(p.room, si)

/** Who pays: indigo the insurer, hatched crimson the family, haldi-striped what is still open. */
export function Strip({ bill, low, high }: { bill: number; low: number; high: number }) {
  const p = (v: number) => (v / Math.max(1, bill)) * 100
  return (
    <span className="strip" aria-hidden="true">
      <i className="maybe" style={{ transform: `translateX(${p(high) - 100}%)` }} />
      <i className="cut" style={{ transform: `translateX(${p(low) - 100}%)` }} />
    </span>
  )
}

export function StripKey({ open }: { open: boolean }) {
  const { t } = useWords()
  return (
    <div className="strip-key" aria-hidden="true">
      <span><i className="sw cut" />{t('plan.sure')}</span>
      {open && <span><i className="sw maybe" />{t('plan.unsure')}</span>}
      <span><i className="sw paid" />{t('paid')}</span>
    </div>
  )
}
