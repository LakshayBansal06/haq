/**
 * A picture of one estimate, made to be sent on WhatsApp: portrait 1080 x 1350, drawn in the browser from the
 * engine's own numbers. It always uses the night palette, so a shared card looks the same whoever sends it.
 * Nothing personal is on it: a policy name, amounts and the question to ask.
 */
export interface CardText {
  lang: 'en' | 'hi'
  policy: string
  label: string // "Your family will likely pay"
  range: [string, string] | [string] // one amount, or low and high
  between: string // the word joining them ("to")
  of: string // "of a ₹2,00,000 bill. The insurer pays …"
  askLabel?: string
  ask?: string
  saves?: string
  legend: [string, string, string] // family, not known, insurer
  disclaimer: string
}
export interface CardNumbers { bill: number; lo: number; hi: number }

const W = 1080
const H = 1350
const M = 84 // the margin
const C = { bg: '#060b14', panel: '#0d1726', line: '#1c2c42', text: '#eef3f9', muted: '#9aabc0', paid: '#22b8a6', cut: '#ff6a55', cut2: '#a8392b', maybe: '#f6b740', mint: '#7df9e1', onMint: '#032620' }

const fam = (lang: string, f: 'display' | 'body' | 'mono') =>
  (f === 'display' ? '"Bricolage"' : f === 'mono' && lang !== 'hi' ? '"JB Mono"' : '"Hanken"') + ', "Anek", system-ui, sans-serif'

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > max && line) { out.push(line); line = word } else line = next
  }
  if (line) out.push(line)
  return out
}

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/** Diagonal stripes in two colours, clipped to the current path: the same marks the site uses. */
function hatch(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, a: string, b: string) {
  ctx.save()
  ctx.clip()
  ctx.fillStyle = a
  ctx.fillRect(x, y, w, h)
  ctx.strokeStyle = b
  ctx.lineWidth = 6
  for (let i = -h; i < w + h; i += 14) {
    ctx.beginPath()
    ctx.moveTo(x + i, y + h)
    ctx.lineTo(x + i + h, y)
    ctx.stroke()
  }
  ctx.restore()
}

function logo(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s / 32, s / 32)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = C.text; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(1, 16); ctx.lineTo(10, 16); ctx.stroke()
  ctx.fillStyle = 'rgba(125,249,225,0.16)'; ctx.strokeStyle = C.mint; ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(16, 4); ctx.lineTo(27, 24); ctx.lineTo(5, 24); ctx.closePath(); ctx.fill(); ctx.stroke()
  ctx.lineWidth = 2.6
  ctx.strokeStyle = C.paid; ctx.beginPath(); ctx.moveTo(21, 14); ctx.lineTo(31, 9); ctx.stroke()
  ctx.strokeStyle = C.cut; ctx.beginPath(); ctx.moveTo(22, 18); ctx.lineTo(31, 22); ctx.stroke()
  ctx.restore()
}

/** Draws the card and returns it as a PNG. Waits for the site's fonts so the card matches the page. */
export async function drawCard(text: CardText, n: CardNumbers): Promise<Blob> {
  const sample = `₹0123456789 ${text.label} ${text.range.join(' ')}`
  await Promise.all(['700 40px "Bricolage"', '500 30px "Hanken"', '500 24px "JB Mono"', '600 30px "Anek"'].map((f) => document.fonts.load(f, sample).catch(() => [])))
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const hi = text.lang === 'hi'

  // the room
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, W, H)
  for (const [gx, gy, r, col] of [[120, -60, 700, 'rgba(34,184,166,0.20)'], [W + 60, 420, 640, 'rgba(255,106,85,0.13)']] as const) {
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, r)
    g.addColorStop(0, col)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }

  // brand
  logo(ctx, M, 74, 56)
  ctx.fillStyle = C.text
  ctx.font = `700 52px ${fam(text.lang, 'display')}`
  ctx.textBaseline = 'middle'
  ctx.fillText('Haq', M + 72, 102)
  ctx.fillStyle = C.muted
  ctx.font = `600 34px ${fam(text.lang, 'body')}`
  ctx.fillText('हक़', M + 72 + ctx.measureText('Haq').width + 70, 104)
  ctx.textBaseline = 'alphabetic'

  // the policy
  let y = 230
  ctx.font = `500 ${hi ? 30 : 26}px ${fam(text.lang, 'mono')}`
  ctx.fillStyle = C.mint
  for (const l of wrap(ctx, text.policy, W - 2 * M).slice(0, 2)) { ctx.fillText(l, M, y); y += 40 }

  // the answer
  y += 50
  ctx.fillStyle = C.muted
  ctx.font = `500 ${hi ? 34 : 28}px ${fam(text.lang, hi ? 'body' : 'mono')}`
  ctx.fillText(hi ? text.label : text.label.toUpperCase(), M, y)
  y += 30
  const lines = text.range.length === 1 ? [text.range[0]] : [`${text.range[0]} ${text.between}`, text.range[1]]
  let size = 132
  ctx.font = `700 ${size}px ${fam(text.lang, 'display')}`
  while (size > 70 && Math.max(...lines.map((l) => ctx.measureText(l).width)) > W - 2 * M) {
    size -= 4
    ctx.font = `700 ${size}px ${fam(text.lang, 'display')}`
  }
  ctx.fillStyle = C.cut
  for (const l of lines) { y += size * 0.98; ctx.fillText(l, M, y) }

  // the bar: family for sure, not known yet, insurer
  y += 56
  const bw = W - 2 * M
  const bh = 38
  const p = (v: number) => (n.bill > 0 ? Math.max(0, Math.min(1, v / n.bill)) : 0)
  round(ctx, M, y, bw, bh, bh / 2)
  ctx.fillStyle = C.paid
  ctx.fill()
  if (n.hi > n.lo) { round(ctx, M, y, bw * p(n.hi), bh, bh / 2); hatch(ctx, M, y, bw * p(n.hi), bh, C.cut, C.maybe) }
  if (n.lo > 0) { round(ctx, M, y, bw * p(n.lo), bh, bh / 2); hatch(ctx, M, y, bw * p(n.lo), bh, C.cut, C.cut2) }
  y += bh + 44
  ctx.font = `500 ${hi ? 26 : 22}px ${fam(text.lang, 'mono')}`
  let lx = M
  for (const [i, label] of text.legend.entries()) {
    if (i === 1 && n.hi === n.lo) continue
    ctx.fillStyle = [C.cut, C.maybe, C.paid][i]!
    round(ctx, lx, y - 18, 30, 20, 4)
    ctx.fill()
    ctx.fillStyle = C.muted
    ctx.fillText(label, lx + 42, y)
    lx += 42 + ctx.measureText(label).width + 44
  }

  // of the bill
  y += 64
  ctx.fillStyle = C.text
  ctx.font = `500 ${hi ? 34 : 32}px ${fam(text.lang, 'body')}`
  for (const l of wrap(ctx, text.of, bw).slice(0, 3)) { ctx.fillText(l, M, y); y += 46 }

  // the question to ask
  if (text.ask && text.askLabel) {
    y += 30
    // the question never drops off the card: its text steps down until the box fits above the small print
    const room = H - 200 - y
    let qs = hi ? 40 : 38
    let q: string[] = []
    let sv: string[] = []
    let boxH = 0
    for (; qs >= 26; qs -= 2) {
      ctx.font = `600 ${qs}px ${fam(text.lang, 'body')}`
      q = wrap(ctx, text.ask, bw - 80) // the question carries its own quotation marks
      ctx.font = `500 ${Math.round(qs * 0.74)}px ${fam(text.lang, 'body')}`
      sv = text.saves ? wrap(ctx, text.saves, bw - 80) : []
      boxH = 100 + q.length * qs * 1.36 + sv.length * qs * 1.05 + (sv.length ? 12 : 0)
      if (boxH <= room) break
    }
    round(ctx, M, y, bw, boxH, 30)
    ctx.fillStyle = C.mint
    ctx.fill()
    ctx.fillStyle = C.onMint
    ctx.font = `600 ${hi ? 28 : 24}px ${fam(text.lang, hi ? 'body' : 'mono')}`
    ctx.fillText(hi ? text.askLabel : text.askLabel.toUpperCase(), M + 40, y + 60)
    ctx.font = `600 ${qs}px ${fam(text.lang, 'body')}`
    let qy = y + 60
    for (const l of q) { qy += qs * 1.36; ctx.fillText(l, M + 40, qy) }
    ctx.font = `500 ${Math.round(qs * 0.74)}px ${fam(text.lang, 'body')}`
    qy += 12
    for (const l of sv) { qy += qs * 1.05; ctx.fillText(l, M + 40, qy) }
  }

  // the small print, always
  ctx.fillStyle = C.line
  ctx.fillRect(M, H - 170, bw, 2)
  ctx.fillStyle = C.muted
  ctx.font = `500 ${hi ? 26 : 24}px ${fam(text.lang, 'body')}`
  let fy = H - 120
  for (const l of wrap(ctx, text.disclaimer, bw).slice(0, 3)) { ctx.fillText(l, M, fy); fy += 34 }

  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('no image'))), 'image/png'))
}

/** Opens the phone's share sheet with the picture where it can; elsewhere saves it. Returns what happened. */
export async function shareCard(blob: Blob, title: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const file = new File([blob], 'haq-estimate.png', { type: 'image/png' })
  // the share sheet on phones, where WhatsApp is; a plain download on computers, where a sheet is a detour
  const phone = matchMedia('(pointer: coarse)').matches
  if (phone && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'haq-estimate.png'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return 'saved'
}
