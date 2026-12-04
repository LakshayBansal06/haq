import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight } from 'lucide-react'
import { BillLight } from '../impact/BillLight.tsx'
import { POLICIES, crashTest, evaluate, inr, plan, policyById, rupees, type CrashReport, type Cut, type Facts, type Line, type Policy } from '@haq/engine'
import { LitText, useMagnetic } from '../cinema.tsx'
import type { Key } from '../i18n.ts'
import { Prism } from '../impact/Prism.tsx'
import { useScene } from '../motion.ts'
import { SAMPLE_STAY, useWords } from '../state.tsx'
import { Strip, roomLimit, useTitle } from '../ui.tsx'

const FACTS: Facts = { ped: false, differentialBilling: true, inNetwork: true, zone: null }
const digit = policyById('arogya-digit')!
const sbi = policyById('arogya-sbi')!
const LEFT = evaluate(digit, SAMPLE_STAY, FACTS)
const RIGHT = evaluate(sbi, SAMPLE_STAY, FACTS)
const GAP = RIGHT.familyPays - LEFT.familyPays
let crashed: CrashReport | null = null
/** Searched once, when first needed, and shared. */
const sbiCrash = () => (crashed ??= crashTest(sbi, { sumInsured: rupees(500000), monthsCovered: 60 }))

/* ---------- 1. Opening ---------- */
function Headline() {
  const { t } = useWords()
  const gap = inr(GAP)
  const [before, after] = t('home.h1', { gap: '\u0000' }).split('\u0000')
  return <h1>{before}<span className="gap">{gap}</span>{after}</h1>
}

/* ---------- 2. One bill, two wordings ---------- */
function Side({ line, max, mirror }: { line: Line; max: number; mirror: boolean }) {
  const { t } = useWords()
  const cut = line.billed - line.payable
  return (
    <td className={mirror ? 'l' : 'r'}>
      <span className="twin-bar" aria-hidden="true" style={{ width: `${Math.max(1.5, (line.billed / max) * 100)}%` }}>
        <i className="cut" style={{ transform: `translateX(${(mirror ? -1 : 1) * (line.payable / line.billed) * 100}%)` }} />
      </span>
      <span className="twin-num"><span className="vh">{t('cut')} </span>{inr(cut)}</span>
    </td>
  )
}

const Uin = ({ v }: { v: string }) => <span lang="en">UIN {v.slice(0, -7)}<wbr />{v.slice(-7)}</span>

function Twin() {
  const { t, lang } = useWords()
  const max = Math.max(...LEFT.lines.map((l) => l.billed))
  const si = inr(SAMPLE_STAY.sumInsured)
  const ref = useScene<HTMLElement>(({ gsap, ScrollTrigger }, el) => {
    const mm = gsap.matchMedia()
    mm.add('(min-width: 62rem) and (min-height: 44rem)', () => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom bottom', scrub: 0.4 } })
      // The finished page is the resting state. It is only taken apart while still below the fold.
      const bars = el.querySelectorAll('.twin-bar')
      const cuts = gsap.utils.toArray<HTMLElement>('.differs .r .cut', el)
      const end = cuts.map((c) => c.style.transform)
      const mark = el.querySelector('.mark-b')
      const gapEl = el.querySelector('.span-gap')
      const apart = () => -((el.querySelector('.gapscale')?.clientWidth ?? 0) * GAP) / LEFT.billed
      tl.set(bars, { scaleX: 0.02 }, 1).set(cuts, { transform: 'translateX(101%)' }, 1).set(mark, { x: apart, rotate: -45 }, 1).set(gapEl, { scaleX: 0, transformOrigin: 'left' }, 1)
      tl.to(bars, { scaleX: 1, duration: 18, ease: 'power2.out', stagger: 0.7 }, 28)
      cuts.forEach((c, i) => tl.to(c, { transform: end[i]!, duration: 9, ease: 'power2.inOut' }, 60 + i * 7))
      tl.to(mark, { x: 0, duration: 24, ease: 'power1.inOut' }, 62).to(gapEl, { scaleX: 1, duration: 24, ease: 'power1.inOut' }, 62)
      tl.to({}, { duration: 8 }, 92)
      return () => ScrollTrigger.refresh()
    })
    mm.add('(max-width: 61.99rem)', () => {
      el.querySelectorAll('tbody tr').forEach((row) => {
        const bars = row.querySelectorAll('.twin-bar')
        if (bars.length) gsap.from(bars, { scaleX: 0.02, duration: 0.6, ease: 'power3.out', immediateRender: false, scrollTrigger: { trigger: row, start: 'top 92%', once: true } })
      })
    })
  }, [lang])

  return (
    <section className="twin" ref={ref}>
      <div className="twin-stage">
        <div className="wrap">
          <header>
            <h2>{t('home.ledger', { bill: inr(LEFT.billed) })}</h2>
            <p>{t('home.room', { rate: inr(SAMPLE_STAY.roomRate), limit: inr(roomLimit(digit, SAMPLE_STAY.sumInsured)!), si })}</p>
            <div className="legend" aria-hidden="true"><span><i className="sw paid" />{t('paid')}</span><span><i className="sw cut" />{t('cut')}</span></div>
          </header>
          <table>
            <caption className="vh">{t('home.ledger', { bill: inr(LEFT.billed) })}</caption>
            <thead>
              <tr>
                <th scope="col"><b>{digit.insurer}</b><Uin v={digit.uin} /></th>
                <th scope="col"><span className="vh">{t('f.bill')}</span></th>
                <th scope="col"><b>{sbi.insurer}</b><Uin v={sbi.uin} /></th>
              </tr>
            </thead>
            <tbody>
              {LEFT.lines.map((a) => {
                const b = RIGHT.lines.find((x) => x.key === a.key)!
                return (
                  <tr key={a.key} className={a.payable === b.payable ? '' : 'differs'}>
                    <Side line={a} max={max} mirror />
                    <th scope="row"><span>{t(`line.${a.key}` as Key)}</span><b>{inr(a.billed)}</b></th>
                    <Side line={b} max={max} mirror={false} />
                  </tr>
                )
              })}
              <tr className="co">
                <td className="l"><span className="twin-num">{inr(LEFT.totals.copay ?? 0)}</span></td>
                <th scope="row"><span>{t('rule.copay')}</span></th>
                <td className="r"><span className="twin-num">{inr(RIGHT.totals.copay ?? 0)}</span></td>
              </tr>
            </tbody>
            <tfoot>
              <tr><td className="l"><strong>{inr(LEFT.familyPays)}</strong></td><th scope="row">{t('home.family')}</th><td className="r"><strong>{inr(RIGHT.familyPays)}</strong></td></tr>
            </tfoot>
          </table>
          <div className="gapscale" aria-hidden="true">
            <span className="span-gap" style={{ left: `${(LEFT.familyPays / LEFT.billed) * 100}%`, width: `${(GAP / LEFT.billed) * 100}%` }} />
            <i className="mark-a" style={{ left: `${(LEFT.familyPays / LEFT.billed) * 100}%` }} />
            <i className="mark-b" style={{ left: `${(RIGHT.familyPays / LEFT.billed) * 100}%` }} />
            <em>{t('home.scale')}</em>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------- 3. The clause ---------- */
/** Words, also split after a slash, so "Rent/ICU" and "Rent/ ICU" are not called different. */
const words = (s: string) => s.match(/[^\s/]+\/?\s*|\/\s*/g) ?? []
const bare = (w: string) => w.trim().replace(/[,;.]$/, '')
/** Marks the words of `a` that are not part of its longest common subsequence with `b`. */
function differing(a: string[], b: string[]): boolean[] {
  const n = a.length
  const m = b.length
  const l = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) l[i]![j] = bare(a[i]!) === bare(b[j]!) ? l[i + 1]![j + 1]! + 1 : Math.max(l[i + 1]![j]!, l[i]![j + 1]!)
  const out: boolean[] = []
  for (let i = 0, j = 0; i < n; i++) {
    if (j < m && bare(a[i]!) === bare(b[j]!)) { out.push(false); j++ } else if (j < m && l[i]![j + 1]! > l[i + 1]![j]!) { j++; i-- } else out.push(true)
  }
  return out
}
const WORD_LINE: [RegExp, Line['key']][] = [[/^consumables/, 'consumables'], [/^implants/, 'implants'], [/^diagnostics/, 'diagnostics']]

function Marked({ policy, other }: { policy: Policy; other: Policy }) {
  const a = words(policy.clauses['proportionate']!.quote)
  const marks = differing(a, words(other.clauses['proportionate']!.quote))
  return (
    <blockquote lang="en">
      {a.map((w, i) => {
        const key = marks[i] ? WORD_LINE.find(([re]) => re.test(w))?.[1] : undefined
        return <span key={i}>{marks[i] ? <mark data-line={key}>{w.trimEnd()}</mark> : w.trimEnd()}{/\s$/.test(w) ? ' ' : ''}</span>
      })}
    </blockquote>
  )
}

function ClauseScene() {
  const { t, lang } = useWords()
  const seen = useRef<HTMLDivElement>(null)
  const [paths, setPaths] = useState<string[]>([])
  const extra = RIGHT.lines.map((b) => ({ key: b.key, amount: b.billed - b.payable - (LEFT.lines.find((x) => x.key === b.key)!.billed - LEFT.lines.find((x) => x.key === b.key)!.payable) })).filter((x) => x.amount !== 0)
  const copay = (RIGHT.totals.copay ?? 0) - (LEFT.totals.copay ?? 0)

  // Measured once the browser lays the section out (the observer fires then), never by forcing a layout before first paint
  useEffect(() => {
    const box = seen.current
    if (!box) return
    const measure = () => {
      const o = box.getBoundingClientRect()
      const next: string[] = []
      for (const { key } of extra) {
        const m = box.querySelector(`.left-clause mark[data-line="${key}"]`)?.getBoundingClientRect()
        const c = box.querySelector(`[data-chip="${key}"]`)?.getBoundingClientRect()
        if (!m || !c) continue
        const x1 = m.left + m.width / 2 - o.left
        const y1 = m.top + m.height * 0.87 - o.top
        const x2 = c.left - o.left
        const y2 = c.top + c.height / 2 - o.top
        // under its own line of text, out to the gutter, then down to the rupees
        const g = box.querySelector('.left-clause')!.getBoundingClientRect().right - o.left + 14 + next.length * 10
        const y = y1 + next.length * 3
        next.push(`M ${x1} ${y} H ${g - 16} Q ${g} ${y}, ${g} ${y + 16} V ${y2 - 16} Q ${g} ${y2}, ${g + 16} ${y2} H ${x2}`)
      }
      setPaths(next)
    }
    const ro = new ResizeObserver(measure)
    ro.observe(box)
    void document.fonts.ready.then(measure)
    return () => ro.disconnect()
  }, [lang]) // eslint-disable-line

  return (
    <section className="clause-scene">
      <div className="wrap" ref={seen} data-reveal="ink">
        <h2>{t('home.why')}</h2>
        <div className="clauses">
          <div className="left-clause"><h3>{digit.insurer} <span lang="en">{digit.clauses['proportionate']!.ref}</span></h3><Marked policy={digit} other={sbi} /></div>
          <div><h3>{sbi.insurer} <span lang="en">{sbi.clauses['proportionate']!.ref}</span></h3><Marked policy={sbi} other={digit} />{sbi.notes[0] && <p className="small" lang="en">{sbi.notes[0]}</p>}</div>
        </div>
        <div className="caused">
          <h3>{t('home.diff')}</h3>
          <dl>
            {extra.map((x) => <div key={x.key} data-chip={x.key}><dt>{t(`line.${x.key}` as Key)}</dt><dd>{inr(x.amount)}</dd></div>)}
            <div><dt>{t('rule.copay')}</dt><dd>{copay < 0 ? '−' : ''}{inr(Math.abs(copay))}</dd></div>
            <div className="sumline"><dt>{t('total')}</dt><dd>{inr(GAP)}</dd></div>
          </dl>
        </div>
        <svg className="threads" aria-hidden="true">{paths.map((d) => <path key={d} d={d} pathLength={1} />)}</svg>
      </div>
    </section>
  )
}

/* ---------- 4. The multiplier ---------- */
const PARTS: Line['key'][] = ['room', 'doctor', 'ot', 'implants', 'diagnostics', 'consumables']
function Multiplier() {
  const { t } = useWords()
  const [rate, setRate] = useState(SAMPLE_STAY.roomRate)
  const crash = sbiCrash()
  const r = useMemo(() => evaluate(sbi, { ...SAMPLE_STAY, roomRate: rate }, FACTS), [rate])
  const x = `₹${crash.worstRoom!.perRupee.toFixed(2)}`
  const limit = roomLimit(sbi, SAMPLE_STAY.sumInsured)!
  const hit = r.lines.filter((l) => l.cuts.some((c: Cut) => c.rule === 'proportionate')).length
  const max = Math.max(...PARTS.map((k) => evaluate(sbi, { ...SAMPLE_STAY, roomRate: rupees(20000) }, FACTS).lines.find((l) => l.key === k)?.billed ?? 0))
  return (
    <section className="multi">
      <div className="wrap">
        <div className="multi-say" data-reveal="rise">
          <h2>{t('home.mult.h', { x })}</h2>
          <p>{t('home.mult.p', { n: crash.searched.toLocaleString('en-IN'), si: inr(SAMPLE_STAY.sumInsured), x })}</p>
          <Link className="btn" to="/crash">{t('home.mult.a')}</Link>
        </div>
        <div className="multi-rig" data-reveal="wipe">
          <div className={`columns${rate > limit ? ' over' : ''}`} aria-hidden="true">
            {PARTS.map((k, i) => {
              const l = r.lines.find((y) => y.key === k)
              const h = l ? (l.billed / max) * 100 : 0
              return (
                <div key={k} style={{ '--i': i } as React.CSSProperties}>
                  <span className="col"><span className="col-in" style={{ transform: `translateY(${100 - h}%)` }}><i className="cut" style={{ transform: `translateY(${l ? ((l.billed - l.payable) / l.billed) * h - 100 : -100}%)` }} /></span></span>
                  <b>{l ? inr(l.billed - l.payable) : inr(0)}</b>
                  <em>{t(`line.${k}` as Key)}</em>
                </div>
              )
            })}
          </div>
          <label className="slide rent">
            <span>{t('home.drag')}: <b>{inr(rate)}</b></span>
            <span className="track-wrap">
              <input type="range" min={2000} max={20000} step={500} value={rate / 100} aria-valuetext={t('home.drag.out', { rate: inr(rate), x: inr(r.familyPays) })} onChange={(e) => setRate(rupees(Number(e.target.value)))} />
              <i className="stop" aria-hidden="true" style={{ left: `calc(0.875rem + (100% - 1.75rem) * ${(limit / 100 - 2000) / 18000})` }}><b>{t('plan.limit')} {inr(limit)}</b></i>
            </span>
          </label>
          <p className="multi-out"><strong>{t('home.drag.out', { rate: inr(rate), x: inr(r.familyPays) })}</strong> {hit ? t('home.drag.over', { n: hit }) : t('home.drag.in')}</p>
        </div>
      </div>
    </section>
  )
}

/* ---------- 5. The question ---------- */
function Question() {
  const { t } = useWords()
  const [answer, setAnswer] = useState<boolean | null>(null)
  const open = useMemo(() => plan(digit, SAMPLE_STAY), [])
  const q = open.questions[0]!
  const now = answer === null ? { low: open.low.result.familyPays, high: open.high.result.familyPays } : q.answers.find((a) => a.value === answer)!
  const bill = open.low.result.billed
  const range = (a: number, b: number) => (a === b ? inr(a) : t('plan.between', { a: inr(a), b: inr(b) }))
  return (
    <section className="question">
      <div className="wrap">
        <div>
          <h2>{t('home.ask.h')}</h2>
          <p>{t('home.ask.p')}</p>
          <Link className="btn" to="/plan">{t('home.ask.a')}</Link>
        </div>
        <div className="narrowing" data-reveal="tilt">
          <blockquote className="say">{t('ask.differentialBilling')}</blockquote>
          <p className="q-range">{range(now.low, now.high)}</p>
          <Strip bill={bill} low={now.low} high={now.high} />
          <div className="switch" role="group" aria-label={t('home.answer')}>
            <button aria-pressed={answer === null} onClick={() => setAnswer(null)}>{t('f.unknown')}</button>
            <button aria-pressed={answer === true} onClick={() => setAnswer(true)}>{t('ans.differentialBilling.true')}</button>
            <button aria-pressed={answer === false} onClick={() => setAnswer(false)}>{t('ans.differentialBilling.false')}</button>
          </div>
        </div>
      </div>
    </section>
  )
}

export default function Home() {
  const { t } = useWords()
  useTitle(t('nav.home'))
  useMagnetic('.home .btn')
  const crash = sbiCrash()
  const n = crash.searched.toLocaleString('en-IN')
  return (
    <div className="home">
      <section className="hero">
        <Prism result={RIGHT} policy={sbi} />
        <div className="hero-in">
          <div className="hero-text">
            <Headline />
            <p className="lead">{t('home.lead')}</p>
            <div className="actions">
              <Link className="btn" to="/read">{t('home.cta.read')}</Link>
              <Link className="btn line" to="/crash">{t('home.cta.sample')}</Link>
            </div>
            <p className="trust">{t('home.trust')}</p>
          </div>
        </div>
      </section>
      <section className="paths">
        <div className="wrap">
          <BillLight />
          <div>
            <h2>{t('paths.h')}</h2>
            <ul>
              <li><Link to="/read"><b>{t('paths.read.h')}</b><span>{t('paths.read.p')}</span><ArrowRight size={22} aria-hidden="true" /></Link></li>
              <li><Link to="/plan"><b>{t('paths.plan.h')}</b><span>{t('paths.plan.p')}</span><ArrowRight size={22} aria-hidden="true" /></Link></li>
              <li><Link to="/compare"><b>{t('paths.compare.h')}</b><span>{t('paths.compare.p')}</span><ArrowRight size={22} aria-hidden="true" /></Link></li>
            </ul>
          </div>
        </div>
      </section>
      <section className="story">
        <div className="wrap">
          <LitText text={t('cine.story', { n, x: `₹${crash.worstRoom!.perRupee.toFixed(2)}` })} />
        </div>
      </section>
      <Twin />
      <ClauseScene />
      <Multiplier />
      <Question />
      <section className="own">
        <div className="wrap">
          <div><h2>{t('home.own.h')}</h2><p>{t('home.own.p')}</p><Link className="btn" to="/read">{t('home.own.a')}</Link></div>
          <div><h2>{t('home.dash.h')}</h2><p>{t('home.dash.p')}</p><Link className="btn" to="/dashboard">{t('home.cta3')}</Link></div>
        </div>
      </section>
      <section className="honest">
        <div className="wrap">
          <h2>{t('home.honest.h')}</h2>
          <p>{t('home.honest.p')}</p>
          <div className="actions">
            <Link className="btn line" to="/proof">{t('home.honest.a')}</Link>
            <Link className="btn" to="/plan">{t('home.cta2')}</Link>
          </div>
        </div>
      </section>
    </div>
  )
}
