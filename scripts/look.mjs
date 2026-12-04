// Walks every page in both languages at three widths, saves screenshots and reports layout faults.
// Run through the browser-automation runner: node browser.mjs http://127.0.0.1:8787/ --script scripts/look.mjs
import { mkdirSync } from 'node:fs'

const PAGES = ['/', '/dashboard', '/crash', '/plan', '/compare', '/read', '/proof', '/nope']
const SIZES = [[1440, 900], [768, 1024], [360, 760]]

export default async function run(page) {
  mkdirSync('shots', { recursive: true })
  const faults = []
  page.on('pageerror', (e) => faults.push(`pageerror ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') faults.push(`console ${m.text()}`) })
  const origin = new URL(page.url()).origin
  for (const lang of ['en', 'hi']) {
    await page.evaluate((l) => localStorage.setItem('haq.lang', l), lang)
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h })
      for (const p of PAGES) {
        await page.goto(origin + p)
        await page.waitForSelector('h1')
        await page.waitForTimeout(1100)
        const found = await page.evaluate(() => {
          const out = []
          const vw = document.documentElement.clientWidth
          if (document.documentElement.scrollWidth > vw) out.push(`sideways scroll ${document.documentElement.scrollWidth - vw}px`)
          for (const el of document.querySelectorAll('button, a, input, select, summary')) {
            const r = el.getBoundingClientRect()
            if (!r.width || el.closest('.skip, p, .sources, .clause')) continue
            const t = el.closest('.input, .tri label, .check, .drop')?.getBoundingClientRect() ?? r
            if (t.height < 43.5) out.push(`small target ${el.tagName} "${el.textContent.trim().slice(0, 24)}" ${Math.round(t.height)}px`)
            if (r.right > vw + 1 && !el.closest('.scroll')) out.push(`off screen "${el.textContent.trim().slice(0, 24)}"`)
          }
          for (const el of document.querySelectorAll('input:not([type=file]), select')) if (!el.labels?.length) out.push('unlabelled control')
          for (const el of document.querySelectorAll('td, th, strong, .btn, h1, h2, h3')) if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).display !== 'inline' && el.clientWidth) out.push(`clipped ${el.tagName} "${el.textContent.trim().slice(0, 24)}"`)
          const hs = [...document.querySelectorAll('h1,h2,h3')].map((e) => +e.tagName[1])
          if (hs.filter((x) => x === 1).length !== 1) out.push('not exactly one h1')
          hs.forEach((x, i) => { if (i && x > hs[i - 1] + 1) out.push('heading skips a level') })
          return [...new Set(out)]
        })
        for (const f of found) faults.push(`${lang} ${w} ${p}: ${f}`)
        await page.screenshot({ path: `shots/${lang}-${w}${p === '/' ? '-home' : p.replace('/', '-')}.png`, fullPage: true })
      }
    }
  }
  return { pages: PAGES.length * SIZES.length * 2, faults }
}
