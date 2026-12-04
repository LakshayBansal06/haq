import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { inr, plan, policyById, rupees, type Stay } from '@haq/engine'
import { api, useApp } from '../state.tsx'
import { ShareCard } from '../ShareCard.tsx'
import { Carried, Ledger, NumberField, Strip, StripKey, short, useTitle } from '../ui.tsx'

interface Saved { id: string; policyId: string; stay: Stay; low: number; high: number; createdAt: string; actualPaid: number | null }

export default function Report() {
  const { id = '' } = useParams()
  const { t, lang, setPolicyId, setStay } = useApp()
  const nav = useNavigate()
  useTitle(t('rep.h'))
  const [rep, setRep] = useState<Saved | null>(null)
  const [state, setState] = useState<'loading' | 'ok' | 'missing' | 'deleted'>('loading')
  const [paid, setPaid] = useState<number | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')
  const key = useMemo(() => { try { return localStorage.getItem(`haq.key.${id}`) } catch { return null } }, [id])

  useEffect(() => {
    let live = true
    setState('loading')
    api<Saved>(`/reports/${encodeURIComponent(id)}`).then((r) => { if (live) { setRep(r); setState('ok') } }, () => { if (live) setState('missing') })
    return () => { live = false }
  }, [id])

  const policy = rep ? policyById(rep.policyId) : undefined
  const result = useMemo(() => (rep && policy ? plan(policy, rep.stay).high.result : null), [rep, policy])
  const auth = { authorization: `Bearer ${key ?? ''}` }
  const record = async () => {
    if (paid === null) return
    setError('')
    try { setRep(await api<Saved>(`/reports/${id}/outcome`, { method: 'PUT', headers: auth, body: JSON.stringify({ actualPaid: paid }) })) } catch { setError(t('rep.fail')) }
  }
  const remove = async () => {
    setError('')
    try {
      await api(`/reports/${id}`, { method: 'DELETE', headers: auth })
      try { localStorage.removeItem(`haq.key.${id}`) } catch { /* storage blocked */ }
      setState('deleted')
    } catch { setError(t('rep.fail')) }
  }

  if (state !== 'ok' || !rep || !policy || !result) {
    return <div className="page blank"><h1>{t('rep.h')}</h1><p className="lead" role="status">{t(state === 'loading' ? 'rep.loading' : state === 'deleted' ? 'rep.deleted' : 'rep.missing')}</p></div>
  }
  return (
    <div className="page narrow report">
      <h1>{t('rep.h')}</h1>
      <p className="lead">{short(policy)}. {t('rep.made', { d: new Date(rep.createdAt).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'long' }) })}</p>
      <section className="answer">
        <h2>{t(rep.low === rep.high ? 'plan.exact' : 'plan.pays')}</h2>
        <Carried><p className="big">{rep.low === rep.high ? inr(rep.low) : t('plan.between', { a: inr(rep.low), b: inr(rep.high) })}</p></Carried>
        <Strip bill={result.billed} low={rep.low} high={rep.high} />
        <StripKey open={rep.low !== rep.high} />
        <div className="actions">
          <button className="btn haldi" onClick={() => { setPolicyId(rep.policyId); setStay(rep.stay); void nav('/plan') }}>{t('rep.open')}</button>
          <ShareCard policy={policy} stay={rep.stay} />
        </div>
      </section>
      <section>
        <h2>{t('plan.lines')}: {t('plan.worst')}</h2>
        <Ledger policy={policy} result={result} />
      </section>
      {rep.actualPaid !== null && <p className="known">{t('rep.recorded', { x: inr(rep.actualPaid) })}</p>}
      {key && (
        <section className="save">
          <h2>{t('rep.actual')}</h2>
          <p>{t('rep.actualp')}</p>
          <NumberField label={t('home.family')} prefix="₹" unit={100} nullable max={rupees(1_00_00_000)} value={paid} onChange={setPaid} />
          <div className="actions">
            <button className="btn" disabled={paid === null} onClick={() => void record()}>{t('rep.record')}</button>
            {confirming
              ? <><button className="btn danger" onClick={() => void remove()}>{t('rep.confirm')}</button><button className="btn line" onClick={() => setConfirming(false)}>{t('rep.keep')}</button></>
              : <button className="btn line" onClick={() => setConfirming(true)}>{t('rep.delete')}</button>}
          </div>
          {error && <p role="alert" className="warn">{error}</p>}
        </section>
      )}
    </div>
  )
}
