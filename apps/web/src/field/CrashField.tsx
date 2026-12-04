import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { RotateCcw } from 'lucide-react'
import { inr, perDayLimit, type Crash, type Policy } from '@haq/engine'
import type { Key } from '../i18n.ts'
import { hasWebGL, useStill } from '../motion.ts'
import { themeRGB, usePrefs } from '../prefs.tsx'
import { useWords } from '../state.tsx'
import { X_TICKS, crashAt, drawStill, nearest, xOf, yOf, type Cloud } from './cloud.ts'
import type { FieldGL } from './field.gl.ts'

export function CrashField({ policy, cloud, cover, onOpen, compact = false }: { compact?: boolean; policy: Policy; cloud: Cloud; cover: { sumInsured: number; monthsCovered: number }; onOpen: (c: Crash) => void }) {
  const { t } = useWords()
  const still = useStill()
  const { prefs } = usePrefs()
  const look = `${prefs.theme} ${prefs.accent}`
  const box = useRef<HTMLDivElement>(null)
  const glCanvas = useRef<HTMLCanvasElement>(null)
  const flat = useRef<HTMLCanvasElement>(null)
  const field = useRef<FieldGL | null>(null)
  const cloudRef = useRef(cloud)
  cloudRef.current = cloud
  const [live, setLive] = useState(false)
  const [picked, setPicked] = useState(cloud.worst)
  useEffect(() => setPicked(cloud.worst), [cloud])
  const index = Math.min(picked, cloud.n - 1)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const still2d = () => { if (flat.current) drawStill(flat.current, cloudRef.current, el.clientWidth, el.clientHeight, themeRGB('--paid'), themeRGB('--cut')) }
    const ro = new ResizeObserver(() => {
      still2d()
      field.current?.resize(el.clientWidth, el.clientHeight)
    })
    ro.observe(el)
    let dead = false
    let io: IntersectionObserver | null = null
    if (!still && hasWebGL()) {
      void import('./field.gl.ts').then(({ createField }) => {
        if (dead || !glCanvas.current) return
        try {
          const f = createField(glCanvas.current, themeRGB('--paid'), themeRGB('--cut'))
          field.current = f
          f.resize(el.clientWidth, el.clientHeight)
          f.show(cloudRef.current, false) // settled, so print and full-page captures are complete
          let struck = false
          io = new IntersectionObserver(([e]) => {
            f.setVisible(e!.isIntersecting)
            if (e!.isIntersecting && !struck) {
              struck = true
              f.show(cloudRef.current, true)
            }
          }, { threshold: 0.25 })
          io.observe(el)
          setLive(true)
        } catch {
          setLive(false) // the 2D drawing underneath stays
        }
      }, () => undefined)
    }
    const lost = (e: Event) => { e.preventDefault(); setLive(false) }
    const c = glCanvas.current
    c?.addEventListener('webglcontextlost', lost)
    return () => {
      dead = true
      ro.disconnect()
      io?.disconnect()
      c?.removeEventListener('webglcontextlost', lost)
      field.current?.dispose()
      field.current = null
      setLive(false)
    }
  }, [still, look])

  const shown = useRef(cloud)
  useEffect(() => {
    const el = box.current
    if (el && flat.current) drawStill(flat.current, cloud, el.clientWidth, el.clientHeight, themeRGB('--paid'), themeRGB('--cut'))
    if (shown.current !== cloud) field.current?.show(cloud, false)
    shown.current = cloud
  }, [cloud])

  const crash = useMemo(() => crashAt(policy, cloud, index, cover), [policy, cloud, index, cover])
  const rank = useMemo(() => cloud.sorted.indexOf(index), [cloud, index])
  const limit = perDayLimit(policy.room, cover.sumInsured)
  const say = t('crash.stay', {
    profile: t(`prof.${crash.profile}` as Key), rate: inr(crash.stay.roomRate), days: crash.stay.roomDays + crash.stay.icuDays,
    pays: inr(crash.result.familyPays), bill: inr(crash.result.billed), share: `${Math.round((crash.result.familyPays / crash.result.billed) * 100)}%`,
  })
  const at = (i: number) => ({ left: `${cloud.xy[i * 2]! * 100}%`, top: `${(1 - cloud.xy[i * 2 + 1]!) * 100}%` })

  const point = (e: PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    const i = nearest(cloud, e.clientX - r.left, e.clientY - r.top, r.width, r.height, e.pointerType === 'mouse' ? 22 : 40)
    if (i !== null) setPicked(i)
  }

  return (
    <figure className={compact ? 'stayfield compact' : 'stayfield'}>
      <figcaption>
        {!compact && <h2>{t('crash.field')}</h2>}
        <p>{t('crash.field.desc')}</p>
      </figcaption>
      <div className="plot">
        <span className="ylabel" aria-hidden="true">{t('crash.y')}</span>
        <div className="yticks" aria-hidden="true">{[100, 75, 50, 25, 0].map((v) => <span key={v} style={{ top: `${(1 - yOf(v / 100)) * 100}%` }}>{v}%</span>)}</div>
        <div className="page-plot" ref={box} onPointerMove={(e) => { if (e.pointerType === 'mouse') point(e) }} onPointerDown={point}>
          {[0.25, 0.5, 0.75].map((v) => <i key={v} className="fold" style={{ top: `${(1 - yOf(v)) * 100}%` }} />)}
          {limit !== null && limit >= 100_000 && xOf(limit) < 1 && <span className="limit" style={{ left: `${xOf(limit) * 100}%` }} aria-hidden="true"><b>{t('plan.limit')} {inr(limit)}</b></span>}
          <canvas ref={flat} className={live ? 'under' : ''} aria-hidden="true" />
          <canvas ref={glCanvas} className={live ? '' : 'under'} aria-hidden="true" />
          <i className="tie" aria-hidden="true" style={at(cloud.worst)}><b>{t('crash.worst')}</b></i>
          <i className="ring hardest" style={at(cloud.worst)} aria-hidden="true" />
          {index !== cloud.worst && <i className="ring" style={at(index)} aria-hidden="true" />}
        </div>
        <div className="xticks" aria-hidden="true">{X_TICKS.map((r) => <span key={r} style={{ left: `${xOf(r) * 100}%` }}>{inr(r)}</span>)}</div>
        <span className="xlabel" aria-hidden="true">{t('crash.x')}</span>
      </div>
      <div className="pick">
        <label className="slide">
          <span>{t('crash.choose')}</span>
          <input type="range" min={0} max={cloud.n - 1} value={rank} aria-valuetext={say} onChange={(e) => setPicked(cloud.sorted[Number(e.target.value)]!)} />
        </label>
        <p className="said">{say}</p>
        <div className="actions">
          <button className="btn line" onClick={() => onOpen(crash)}>{t('crash.open')}</button>
          {live && <button className="btn line" onClick={() => field.current?.show(cloud, true)}><RotateCcw size={17} aria-hidden="true" />{t('crash.replay')}</button>}
        </div>
      </div>
    </figure>
  )
}
