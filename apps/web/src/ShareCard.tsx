import { useState } from 'react'
import { Share2 } from 'lucide-react'
import { inr, plan, type Policy, type Stay } from '@haq/engine'
import type { Key } from './i18n.ts'
import { useWords } from './state.tsx'

/** Turns the estimate for this stay into a picture and hands it to the share sheet, or saves it. */
export function ShareCard({ policy, stay }: { policy: Policy; stay: Stay }) {
  const { t, lang } = useWords()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const go = async () => {
    setBusy(true)
    setNote(t('share.making'))
    try {
      const r = plan(policy, stay)
      const lo = r.low.result.familyPays
      const hi = r.high.result.familyPays
      const bill = r.high.result.billed
      const top = r.questions.find((q) => q.saves > 0)
      const [, between = ' '] = t('plan.between', { a: '\u0000', b: '\u0001' }).match(/\u0000(.*)\u0001/) ?? []
      const stop = lang === 'hi' ? '।' : '.'
      const { drawCard, shareCard } = await import('./share.ts')
      const blob = await drawCard({
        lang,
        policy: `${policy.insurer} · ${policy.product}`,
        label: t(lo === hi ? 'plan.exact' : 'plan.pays'),
        range: lo === hi ? [inr(lo)] : [inr(lo), inr(hi)],
        between: between.trim(),
        of: [t('plan.ofbill', { bill: inr(bill) }), lo === hi ? t('plan.insurer', { a: inr(bill - lo) }) : t('plan.insurer2', { a: inr(bill - hi), b: inr(bill - lo) })].join(stop + ' ') + stop,
        ...(top ? { askLabel: t('plan.q'), ask: t(`ask.${top.key}` as Key), saves: t('plan.q.saves', { x: inr(top.saves) }) } : {}),
        legend: [t('plan.sure'), t('plan.unsure'), t('paid')],
        disclaimer: t('disclaimer'),
      }, { bill, lo, hi })
      const how = await shareCard(blob, t('share.title'))
      setNote(how === 'cancelled' ? '' : t(how === 'shared' ? 'share.shared' : 'share.saved'))
    } catch {
      setNote(t('share.fail'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className="btn line" disabled={busy} onClick={() => void go()}><Share2 size={18} aria-hidden="true" />{t('share.btn')}</button>
      <p className="share-note small" role="status">{note}</p>
    </>
  )
}
