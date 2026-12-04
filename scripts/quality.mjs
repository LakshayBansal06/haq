// Still mode, no WebGL, print, keyboard, CSP, contrast and speed. Run through the browser-automation runner.
import { mkdirSync } from 'node:fs'

const PAGES = ['/', '/dashboard', '/crash', '/plan', '/compare', '/read', '/proof', '/nope']

export default async function run(page) {
  mkdirSync('shots', { recursive: true })
  const origin = new URL(page.url()).origin
  const browser = page.context().browser()
  const out = { done: [], noise: [] }
  const ok = (name, cond, extra = '') => out.done.push(`${cond ? 'ok  ' : 'FAIL'} ${name} ${extra}`)
  const listen = (p, tag) => {
    p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) out.noise.push(`${tag}: ${m.text()}`) })
    p.on('pageerror', (e) => out.noise.push(`${tag}: ${e.message}`))
  }
  const fresh = async (opts, tag, init) => {
    const ctx = await browser.newContext(opts)
    // the driver runs init scripts in an isolated world, so page-level changes go in through the HTML
    if (init) await ctx.route((u) => u.origin === origin && !/\.\w+$/.test(u.pathname) && !u.pathname.startsWith('/api'), async (r) => {
      const res = await r.fetch()
      const headers = { ...res.headers() }
      delete headers['content-security-policy']
      await r.fulfill({ status: res.status(), headers, body: (await res.text()).replace('<head>', `<head><script>(${init})()</scr` + 'ipt>') })
    })
    const p = await ctx.newPage()
    listen(p, tag)
    return { ctx, p }
  }

  // still mode
  {
    const { ctx, p } = await fresh({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' }, 'still')
    for (const path of PAGES) {
      await p.goto(origin + path)
      await p.waitForSelector('h1')
      await p.waitForTimeout(700)
      const s = await p.evaluate(() => ({ anim: document.getAnimations().filter((a) => a.playState === 'running').length, gl: performance.getEntriesByType('resource').filter((r) => /three|book\.gl|field\.gl|gsap/.test(r.name)).length }))
      ok(`still ${path}: nothing runs, no 3D or GSAP loaded`, s.anim === 0 && s.gl === 0, JSON.stringify(s))
      await p.screenshot({ path: `shots/still${path === '/' ? '-home' : path.replace('/', '-')}.png`, fullPage: true })
    }
    await ctx.close()
  }
  // no WebGL
  {
    const { ctx, p } = await fresh({ viewport: { width: 1280, height: 900 } }, 'nogl', () => {
      const g = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (t, ...a) { return String(t).startsWith('webgl') ? null : g.call(this, t, ...a) }
    })
    await p.goto(origin)
    await p.waitForTimeout(2500)
    ok('no WebGL: three.js is never loaded', await p.evaluate(() => !performance.getEntriesByType('resource').some((r) => /three/.test(r.name))))
    ok('no WebGL: the drawn prism and its figures show', await p.locator('.prism-still').isVisible() && (await p.locator('.tag-cut').innerText()).includes('₹'))
    await p.goto(`${origin}/crash`)
    await p.waitForSelector('.stayfield')
    await p.waitForTimeout(800)
    ok('no WebGL: the field is drawn in 2D', await p.evaluate(() => {
      const c = document.querySelector('.page-plot canvas')
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      let n = 0
      for (let i = 3; i < d.length; i += 4) if (d[i]) n++
      return n > 5000 && getComputedStyle(c).visibility === 'visible'
    }))
    await p.screenshot({ path: 'shots/nogl-crash.png' })
    await ctx.close()
  }
  // print
  {
    const { ctx, p } = await fresh({ viewport: { width: 794, height: 1123 } }, 'print')
    for (const path of ['/plan', '/crash', '/']) {
      await p.goto(origin + path)
      await p.waitForSelector('h1')
      await p.waitForTimeout(900)
      await p.emulateMedia({ media: 'print' })
      await p.screenshot({ path: `shots/print${path === '/' ? '-home' : path.replace('/', '-')}.png`, fullPage: true })
      ok(`print ${path}: chrome hidden, content kept`, await p.evaluate(() => getComputedStyle(document.querySelector('.top')).display === 'none' && document.querySelector('h1').offsetHeight > 0))
      await p.emulateMedia({ media: 'screen' })
    }
    await ctx.close()
  }
  // keyboard
  {
    const { ctx, p } = await fresh({ viewport: { width: 360, height: 740 } }, 'keys')
    await p.goto(origin)
    await p.waitForSelector('h1')
    const burger = p.getByRole('button', { name: 'Menu' })
    await burger.focus()
    await p.keyboard.press('Enter')
    ok('menu opens by keyboard and the page behind is inert', await p.evaluate(() => document.querySelector('#nav').classList.contains('open') && document.querySelector('main').inert))
    await p.waitForTimeout(900)
    await p.screenshot({ path: 'shots/menu-360.png' })
    await p.keyboard.press('Escape')
    ok('Escape closes it and returns focus', await p.evaluate(() => document.activeElement.classList.contains('burger') && !document.querySelector('#nav').classList.contains('open')))
    await p.locator('.rent input').focus()
    await p.keyboard.press('ArrowLeft')
    ok('rent slider works by keyboard', (await p.locator('.multi-out').innerText()).includes('₹7,500'))
    await p.goto(`${origin}/plan`)
    await p.waitForSelector('.answer')
    const seen = []
    for (let i = 0; i < 70; i++) {
      await p.keyboard.press('Tab')
      const r = await p.evaluate(() => {
        const e = document.activeElement
        const b = e.getBoundingClientRect()
        return { in: b.bottom > 0 && b.top < innerHeight, covered: e.matches('input,select,button') && b.top < 72 && !e.closest('.top') }
      })
      seen.push(r)
    }
    ok('tabbing through Plan never lands offscreen or under the header', seen.every((r) => r.in && !r.covered), `${seen.filter((r) => !r.in || r.covered).length} bad of ${seen.length}`)
    await ctx.close()
  }
  // contrast of every text node against its nearest opaque background colour (photographic or woven grounds use their base colour)
  {
    const { ctx, p } = await fresh({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' }, 'contrast')
    const bad = []
    for (const theme of ['monsoon', 'midnight', 'daylight', 'sand']) for (const path of PAGES) {
      await p.goto(origin + path)
      await p.evaluate((th) => localStorage.setItem('haq.prefs', JSON.stringify({ theme: th })), theme)
      await p.reload()
      await p.waitForSelector('h1')
      await p.waitForTimeout(500)
      bad.push(...(await p.evaluate((path) => {
        // color-mix() comes back as color(srgb r g b) with 0 to 1 channels
        const rgb = (s) => { const n = (s.match(/[\d.]+/g) ?? []).map(Number); return s.startsWith('color(srgb') ? [n[0] * 255, n[1] * 255, n[2] * 255, ...n.slice(3)] : n }
        const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0)
        const res = new Set()
        for (const el of document.querySelectorAll('main *, footer *, header *')) {
          if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || !el.offsetParent || el.closest('.vh, [aria-hidden="true"], :disabled')) continue
          const cs = getComputedStyle(el)
          if (cs.visibility === 'hidden') continue
          let b = el
          let bg = null
          while (b && !bg) { const c = rgb(getComputedStyle(b).backgroundColor); if (c.length === 3 || c[3] === 1) bg = c; b = b.parentElement }
          const a = lum(rgb(cs.color)) + 0.05
          const c = lum(bg ?? [255, 255, 255]) + 0.05
          const ratio = Math.max(a, c) / Math.min(a, c)
          const size = parseFloat(cs.fontSize)
          if (ratio < (size >= 24 || (size >= 18.66 && cs.fontWeight >= 700) ? 3 : 4.5)) res.add(`${document.documentElement.dataset.theme} ${path} "${el.textContent.trim().slice(0, 30)}" ${ratio.toFixed(2)}`)
        }
        return [...res]
      }, path)))
    }
    ok('text contrast meets AA', bad.length === 0, `${bad.length}: ${bad.slice(0, 14).join(' | ')}`)
    await ctx.close()
  }
  // speed: phone, 4x slower CPU, about 4G
  {
    out.speed = {}
    // the runner's own tab sits on Home with its 3D scene running; park it so it does not share the CPU being measured
    await page.goto('about:blank')
    for (const path of ['/', '/crash', '/plan']) {
      const { ctx, p } = await fresh({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 'speed')
      const cdp = await ctx.newCDPSession(p)
      await cdp.send('Network.enable')
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 })
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      await p.goto(origin + path, { waitUntil: 'load' })
      await p.evaluate(() => {
        window.__m = { cls: 0, lcp: 0, inp: 0 }
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value }).observe({ type: 'layout-shift', buffered: true })
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lcp = e.startTime }).observe({ type: 'largest-contentful-paint', buffered: true })
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.interactionId) window.__m.inp = Math.max(window.__m.inp, e.duration) }).observe({ type: 'event', durationThreshold: 16, buffered: true })
      })
      await p.waitForTimeout(6000)
      const fps = await p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; performance.now() - t0 < 1500 ? requestAnimationFrame(f) : res(Math.round(n / 1.5)) }; requestAnimationFrame(f) }))
      let replayFps = null
      if (path === '/crash') {
        await p.locator('.stayfield').scrollIntoViewIfNeeded()
        await p.locator('.stayfield .btn').last().tap()
        replayFps = await p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; performance.now() - t0 < 1400 ? requestAnimationFrame(f) : res(Math.round(n / 1.4)) }; requestAnimationFrame(f) }))
        for (const v of ['arogya-sbi', 'national-parivar-plus-a', 'nia-floater']) { await p.getByLabel('Policy').selectOption(v); await p.waitForTimeout(900) }
      }
      if (path === '/') { await p.locator('.rent input').scrollIntoViewIfNeeded(); await p.locator('.rent input').focus(); for (let i = 0; i < 6; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(120) } }
      if (path === '/plan') { await p.getByLabel('Room per day').fill('9000'); await p.getByLabel('Room per day').press('0'); await p.locator('.tri input').nth(1).tap({ force: true }); await p.waitForTimeout(500) }
      out.speed[path] = { ...(await p.evaluate(() => window.__m)), idleFps: fps, replayFps }
      await ctx.close()
    }
  }
  out.failed = out.done.filter((x) => x.startsWith('FAIL'))
  out.done = out.done.length
  return out
}
