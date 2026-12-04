import { useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router'
import { FileText, Lock } from 'lucide-react'
import { policyFromConfirmed, readPolicyText, rupees, type Confirmed, type Found, type ReadResult } from '@haq/engine'
import { useApp } from '../state.tsx'
import { Field, NumberField, Select, short, useTitle } from '../ui.tsx'

const MAX_BYTES = 15 * 1024 * 1024

async function pdfText(file: File, onPage: (a: number, b: number) => void): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const doc = await task.promise
    const pages = Math.min(doc.numPages, 150)
    const out: string[] = []
    for (let i = 1; i <= pages; i++) {
      onPage(i, pages)
      const content = await (await doc.getPage(i)).getTextContent()
      out.push(content.items.map((x) => ('str' in x ? x.str : '')).join(' '))
    }
    return out.join('\n')
  } finally {
    await task.destroy()
  }
}

const blank = (r: ReadResult, name: string): Confirmed => ({
  name, sumInsured: rupees(500000),
  roomPct: r.roomPct?.value ?? null, roomCap: r.roomCap?.value ?? null, icuPct: r.icuPct?.value ?? null, icuCap: r.icuCap?.value ?? null,
  copay: r.copay?.value ?? null, pedMonths: r.pedMonths?.value ?? 36, proportionate: r.proportionate?.value ?? 'none', differentialExempt: r.differentialExempt !== null,
})

export default function Read() {
  const { t, setUploaded, setPolicyId } = useApp()
  const nav = useNavigate()
  useTitle(t('read.h'))
  const [progress, setProgress] = useState<[number, number] | null>(null)
  const [error, setError] = useState('')
  const [read, setRead] = useState<ReadResult | null>(null)
  const [form, setForm] = useState<Confirmed | null>(null)

  const start = async (file: File | undefined) => {
    if (!file || progress) return
    setError('')
    setRead(null)
    setForm(null)
    if (file.size > MAX_BYTES) return setError(t('read.big'))
    setProgress([0, 0])
    try {
      const r = readPolicyText(await pdfText(file, (a, b) => setProgress([a, b])))
      if (r.chars < 500) setError(t('read.scan'))
      setRead(r)
      setForm(blank(r, file.name.replace(/\.pdf$/i, '').slice(0, 80)))
    } catch {
      setError(t('read.bad'))
    } finally {
      setProgress(null)
    }
  }
  const manual = () => {
    const r = readPolicyText('')
    setError('')
    setRead(r)
    setForm(blank(r, ''))
  }
  const set = (o: Partial<Confirmed>) => setForm((f) => (f ? { ...f, ...o } : f))
  const words = (f: Found<unknown> | null) => (f ? <blockquote className="quote" lang="en">{f.quote}</blockquote> : <p className="hint">{t('read.notfound')}</p>)
  const drop = (e: DragEvent) => {
    e.preventDefault()
    void start(e.dataTransfer.files[0])
  }

  return (
    <div className="page read">
      <h1>{t('read.h')}</h1>
      <p className="lead">{t('read.p')}</p>
      <div className={progress ? 'desk reading' : 'desk'}>
      <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={drop}>
        <input type="file" accept="application/pdf,.pdf" onChange={(e) => { void start(e.target.files?.[0]); e.target.value = '' }} />
        <FileText size={30} aria-hidden="true" />
        <strong>{t('read.pick')}</strong> <span>{t('read.drop')}</span>
        <span className="safe"><Lock size={16} aria-hidden="true" />{t('read.safe')}</span>
      </label>
      {progress && progress[1] > 0 && (
        <div className="lamp" aria-hidden="true">
          <span className="leaf-turn" key={progress[0]}>{progress[0]}</span>
          <span className="lamp-bar"><i style={{ transform: `translateX(${(progress[0] / progress[1]) * 100 - 100}%)` }} /></span>
        </div>
      )}
      </div>
      <p role="status" className="status">{progress && progress[1] > 0 ? t('read.busy', { a: progress[0], b: progress[1] }) : ''}</p>
      {error && <p role="alert" className="warn">{error}</p>}
      {!read && <button className="btn line" onClick={manual}>{t('read.manual')}</button>}

      {read?.known && (
        <div className="known">
          <p>{t('read.known', { name: short(read.known) })}</p>
          <button className="btn" onClick={() => { setPolicyId(read.known!.id); void nav('/crash') }}>{t('read.useknown')}</button>
        </div>
      )}
      {read && form && !read.known && (
        <form className="confirm" onSubmit={(e) => { e.preventDefault(); setUploaded(policyFromConfirmed(form, read)); void nav('/crash') }}>
          <h2>{t('read.confirm')}</h2>
          <Field label={t('read.name')}>{(id) => <span className="input"><input id={id} value={form.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} /></span>}</Field>
          <NumberField label={t('read.si')} prefix="₹" unit={100} max={rupees(1_00_00_000)} value={form.sumInsured} onChange={(v) => set({ sumInsured: Math.max(100, v ?? 0) })} />
          <div className="found"><NumberField label={t('read.roompct')} nullable max={100} value={form.roomPct} onChange={(v) => set({ roomPct: v || null })} />{words(read.roomPct)}</div>
          <div className="found"><NumberField label={t('read.roomcap')} prefix="₹" unit={100} nullable max={rupees(1_000_000)} value={form.roomCap} onChange={(v) => set({ roomCap: v || null })} />{words(read.roomCap)}</div>
          <div className="found"><NumberField label={t('read.icupct')} nullable max={100} value={form.icuPct} onChange={(v) => set({ icuPct: v || null })} />{words(read.icuPct)}</div>
          <div className="found"><NumberField label={t('read.icucap')} prefix="₹" unit={100} nullable max={rupees(1_000_000)} value={form.icuCap} onChange={(v) => set({ icuCap: v || null })} />{words(read.icuCap)}</div>
          <div className="found"><NumberField label={t('read.copay')} nullable max={100} value={form.copay} onChange={(v) => set({ copay: v })} />{words(read.copay)}</div>
          <div className="found"><NumberField label={t('read.ped')} max={60} value={form.pedMonths} onChange={(v) => set({ pedMonths: Math.round(v ?? 0) })} />{words(read.pedMonths)}</div>
          <div className="found">
            <Select label={t('read.prop')} value={form.proportionate} onChange={(v) => set({ proportionate: v })}
              options={[{ value: 'none', label: t('read.prop.none') }, { value: 'associated', label: t('read.prop.associated') }, { value: 'allExceptMedicines', label: t('read.prop.allExceptMedicines') }]} />
            {words(read.proportionate)}
          </div>
          {form.proportionate !== 'none' && (
            <div className="found">
              <label className="check"><input type="checkbox" checked={form.differentialExempt} onChange={(e) => set({ differentialExempt: e.target.checked })} />{t('read.diff')}</label>
              {words(read.differentialExempt)}
            </div>
          )}
          <button className="btn" type="submit">{t('read.use')}</button>
        </form>
      )}
    </div>
  )
}
