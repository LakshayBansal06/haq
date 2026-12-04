// Checks that every clause quote appears word for word in the source document it cites.
// Usage: node scripts/verify-quotes.ts <folder of extracted .txt files>
// The documents are not redistributed here; the result is recorded in bench/quotes.json.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { POLICIES, normalise } from '../packages/engine/src/index.ts'

const dir = process.argv[2]
if (!dir) throw new Error('give the folder of extracted text')
const docs = readdirSync(dir).filter((f) => f.endsWith('.txt')).map((f) => normalise(readFileSync(join(dir, f), 'utf8')))

const out = POLICIES.map((p) => {
  // the document is found by its UIN (one prospectus loses its first letter to the page footer)
  const doc = docs.find((d) => d.includes(p.uin) || d.includes(p.uin.slice(1)))
  const missing = Object.entries(p.clauses).filter(([, c]) => !doc?.includes(normalise(c.quote))).map(([k]) => k)
  return { id: p.id, uin: p.uin, document: !!doc, quotes: Object.keys(p.clauses).length, missing }
})
console.table(out.map((o) => ({ ...o, missing: o.missing.join(' ') })))
writeFileSync('bench/quotes.json', JSON.stringify({ checked: new Date().toISOString().slice(0, 10), results: out }, null, 2) + '\n')
if (out.some((o) => !o.document || o.missing.length)) process.exitCode = 1
