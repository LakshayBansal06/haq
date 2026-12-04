import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Check, EyeOff, GripVertical, Maximize2, Minimize2, Pencil, Plus } from 'lucide-react'
import { inr, plan } from '@haq/engine'
import type { Key } from '../i18n.ts'
import { useStill } from '../motion.ts'
import { PRESETS, usePrefs, type Tile } from '../prefs.tsx'
import { fitStay, useApp, useWords } from '../state.tsx'
import { ShareCard } from '../ShareCard.tsx'
import { short, useTitle } from '../ui.tsx'
import { WIDGETS, type Desk } from './widgets.tsx'

const ROW = 8

/** Keeps each tile as tall as its content, so tiles of different heights pack without holes. */
function useSpan(ref: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current
    const inner = el?.firstElementChild as HTMLElement | null
    if (!el || !inner) return
    const fit = () => {
      const gap = parseFloat(getComputedStyle(el.parentElement!).columnGap) || 0
      el.style.gridRowEnd = `span ${Math.ceil((inner.offsetHeight + gap) / ROW)}`
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(inner)
    return () => ro.disconnect()
  }, [ref])
}

interface TileProps { tile: Tile; desk: Desk; edit: boolean; held: boolean; i: number; onGrab: (e: PointerEvent, id: string) => void; onStretch: (e: PointerEvent, id: string) => void; onKey: (e: KeyboardEvent, id: string) => void; onWidth: (id: string, by: number) => void; onHide: (id: string) => void }

function TileBox({ tile, desk, edit, held, i, onGrab, onStretch, onKey, onWidth, onHide }: TileProps) {
  const { t } = useWords()
  const ref = useRef<HTMLElement>(null)
  useSpan(ref)
  const w = WIDGETS[tile.id]!
  const name = t(w.title)
  return (
    <section ref={ref} className={`tile w${tile.w}${held ? ' held' : ''}`} data-tile={tile.id} aria-label={name} style={{ '--i': i } as React.CSSProperties}>
      <div className="tile-in">
        <header>
          <h2>{name}</h2>
          {edit && (
            <div className="tile-tools">
              <button className="icon" aria-label={t('dash.narrow', { name })} disabled={tile.w === 1} onClick={() => onWidth(tile.id, -1)}><Minimize2 size={17} /></button>
              <button className="icon" aria-label={t('dash.widen', { name })} disabled={tile.w === 4} onClick={() => onWidth(tile.id, 1)}><Maximize2 size={17} /></button>
              <button className="icon" aria-label={t('dash.hide', { name })} onClick={() => onHide(tile.id)}><EyeOff size={17} /></button>
              <button className="icon grip" aria-label={t('dash.move', { name })} onPointerDown={(e) => onGrab(e, tile.id)} onKeyDown={(e) => onKey(e, tile.id)}><GripVertical size={18} /></button>
            </div>
          )}
        </header>
        <div className="tile-body">{w.view(desk)}</div>
        {edit && <span className="stretch" aria-hidden="true" onPointerDown={(e) => onStretch(e, tile.id)} />}
      </div>
    </section>
  )
}

export default function Dashboard() {
  const { t, policy, stay, setStay } = useApp()
  const { prefs, set } = usePrefs()
  const still = useStill()
  useTitle(t('nav.dash'))
  const [edit, setEdit] = useState(false)
  const [held, setHeld] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  const grid = useRef<HTMLDivElement>(null)
  const tiles = useMemo(() => prefs.tiles.filter((x) => WIDGETS[x.id]), [prefs.tiles])
  const tilesRef = useRef(tiles)
  tilesRef.current = tiles

  useEffect(() => {
    const fitted = fitStay(policy, stay)
    if (JSON.stringify(fitted) !== JSON.stringify(stay)) setStay(fitted)
  }, [policy]) // eslint-disable-line

  const range = (a: number, b: number) => (a === b ? inr(a) : t('plan.between', { a: inr(a), b: inr(b) }))
  const desk = useMemo<Desk>(() => ({ policy, stay, plan: plan(policy, stay), set: (o) => setStay({ ...stay, ...o }) }), [policy, stay, setStay])

  // FLIP: tiles glide to their new places instead of jumping
  const before = useRef(new Map<string, DOMRect>())
  const remember = () => {
    before.current = new Map([...(grid.current?.querySelectorAll<HTMLElement>('[data-tile]') ?? [])].map((e) => [e.dataset['tile']!, e.getBoundingClientRect()]))
  }
  useLayoutEffect(() => {
    const old = before.current
    before.current = new Map()
    if (still || !old.size) return
    for (const e of grid.current?.querySelectorAll<HTMLElement>('[data-tile]') ?? []) {
      const a = old.get(e.dataset['tile']!)
      const b = e.getBoundingClientRect()
      if (!a) e.animate([{ opacity: 0, transform: 'scale(.92)' }, {}], { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)' })
      else if (a.left !== b.left || a.top !== b.top) e.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, {}], { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' })
    }
  }, [tiles, still])

  const put = (next: Tile[]) => {
    remember()
    set({ tiles: next })
  }
  const move = (id: string, to: number) => {
    const list = [...tilesRef.current]
    const from = list.findIndex((x) => x.id === id)
    if (from < 0 || to < 0 || to >= list.length || to === from) return
    list.splice(to, 0, ...list.splice(from, 1))
    put(list)
    setSaid(t('dash.moved', { name: t(WIDGETS[id]!.title), n: to + 1, all: list.length }))
  }
  const width = (id: string, by: number) => put(tilesRef.current.map((x) => (x.id === id ? { ...x, w: Math.max(1, Math.min(4, x.w + by)) as Tile['w'] } : x)))
  const hide = (id: string) => {
    put(tilesRef.current.filter((x) => x.id !== id))
    setSaid(t('dash.hidden', { name: t(WIDGETS[id]!.title) }))
  }

  const grab = (e: PointerEvent, id: string) => {
    if (e.button !== 0) return
    e.preventDefault()
    const btn = e.currentTarget as HTMLElement
    btn.setPointerCapture(e.pointerId)
    setHeld(id)
    let last = 0
    const onMove = (m: globalThis.PointerEvent) => {
      if (m.clientY < 90) window.scrollBy(0, -14)
      else if (m.clientY > innerHeight - 60) window.scrollBy(0, 14)
      if (m.timeStamp - last < 130) return
      const over = document.elementsFromPoint(m.clientX, m.clientY).map((x) => x.closest<HTMLElement>('[data-tile]')).find((x) => x && x.dataset['tile'] !== id)
      if (!over) return
      last = m.timeStamp
      move(id, tilesRef.current.findIndex((x) => x.id === over.dataset['tile']))
    }
    const stop = () => {
      btn.removeEventListener('pointermove', onMove)
      btn.removeEventListener('pointerup', stop)
      btn.removeEventListener('pointercancel', stop)
      setHeld(null)
    }
    btn.addEventListener('pointermove', onMove)
    btn.addEventListener('pointerup', stop)
    btn.addEventListener('pointercancel', stop)
  }
  const stretch = (e: PointerEvent, id: string) => {
    if (e.button !== 0 || !grid.current) return
    e.preventDefault()
    const h = e.currentTarget as HTMLElement
    h.setPointerCapture(e.pointerId)
    const tileEl = h.closest<HTMLElement>('[data-tile]')!
    const cols = getComputedStyle(grid.current).gridTemplateColumns.split(' ').length
    const one = grid.current.clientWidth / cols
    const left = tileEl.getBoundingClientRect().left
    const onMove = (m: globalThis.PointerEvent) => {
      const w = Math.max(1, Math.min(4, Math.round((m.clientX - left) / one))) as Tile['w']
      const now = tilesRef.current.find((x) => x.id === id)
      if (now && now.w !== w) put(tilesRef.current.map((x) => (x.id === id ? { ...x, w } : x)))
    }
    const stop = () => {
      h.removeEventListener('pointermove', onMove)
      h.removeEventListener('pointerup', stop)
      h.removeEventListener('pointercancel', stop)
    }
    h.addEventListener('pointermove', onMove)
    h.addEventListener('pointerup', stop)
    h.addEventListener('pointercancel', stop)
  }
  const key = (e: KeyboardEvent, id: string) => {
    const at = tilesRef.current.findIndex((x) => x.id === id)
    const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]
    if (!by) return
    e.preventDefault()
    const el = e.currentTarget as HTMLElement
    move(id, at + by)
    requestAnimationFrame(() => el.focus())
  }
  const missing = Object.keys(WIDGETS).filter((id) => !tiles.some((x) => x.id === id))

  return (
    <div className={edit ? 'dash editing' : 'dash'}>
      <div className="dash-head">
        <div>
          <h1>{t('nav.dash')}</h1>
          <p className="lead">{t('dash.p', { name: short(policy) })}</p>
        </div>
        <div className="actions">
          {edit && (['family', 'judge', 'analyst'] as const).map((p) => <button key={p} className="btn line" onClick={() => put(PRESETS[p])}>{t(`dash.preset.${p}` as Key)}</button>)}
          <button className={edit ? 'btn' : 'btn line'} aria-pressed={edit} onClick={() => setEdit(!edit)}>{edit ? <Check size={18} aria-hidden="true" /> : <Pencil size={18} aria-hidden="true" />}{t(edit ? 'dash.done' : 'dash.edit')}</button>
        </div>
      </div>
      <section className="band" aria-label={t('dash.band.label')}>
        <dl>
          <div className="b-cut"><dt>{t('cut')}</dt><dd>{range(desk.plan.low.result.familyPays, desk.plan.high.result.familyPays)}</dd></div>
          <div className="b-paid"><dt>{t('paid')}</dt><dd>{range(desk.plan.high.result.insurerPays, desk.plan.low.result.insurerPays)}</dd></div>
          <div><dt>{t('billed')}</dt><dd>{inr(desk.plan.high.result.billed)}</dd></div>
          <div><dt>{t('dash.band.open')}</dt><dd>{desk.plan.questions.filter((q) => q.saves > 0).length}</dd></div>
        </dl>
        <div className="actions"><ShareCard policy={policy} stay={stay} /></div>
      </section>
      {edit && <p className="small dash-hint">{t('dash.hint')}</p>}
      <p className="vh" role="status">{said}</p>
      <div className="dash-grid" ref={grid}>
        {tiles.map((x, i) => <TileBox key={x.id} tile={x} i={i} desk={desk} edit={edit} held={held === x.id} onGrab={grab} onStretch={stretch} onKey={key} onWidth={width} onHide={hide} />)}
      </div>
      {!tiles.length && <p className="empty">{t('dash.empty')}</p>}
      {edit && missing.length > 0 && (
        <section className="tray">
          <h2>{t('dash.add')}</h2>
          <div className="actions">{missing.map((id) => <button key={id} className="btn line" onClick={() => put([...tiles, { id, w: 2 }])}><Plus size={17} aria-hidden="true" />{t(WIDGETS[id]!.title)}</button>)}</div>
        </section>
      )}
    </div>
  )
}
