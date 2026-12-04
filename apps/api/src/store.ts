import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import type { Stay } from '@haq/engine'

const hash = (s: string) => createHash('sha256').update(s).digest()
const id = (n: number) => randomBytes(n).toString('base64url')

export interface Report { id: string; policyId: string; stay: Stay; low: number; high: number; createdAt: string; actualPaid: number | null }
interface Row { id: string; key_hash: Uint8Array; policy_id: string; stay: string; low: number; high: number; created_at: string; actual_paid: number | null }

/** Reports hold numbers only: no name, phone, document or IP address is ever written. */
export function openStore(path: string) {
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY, key_hash BLOB NOT NULL, policy_id TEXT NOT NULL, stay TEXT NOT NULL,
      low INTEGER NOT NULL, high INTEGER NOT NULL, created_at TEXT NOT NULL, actual_paid INTEGER
    ) STRICT;
    CREATE INDEX IF NOT EXISTS reports_created ON reports(created_at);
  `)
  const insert = db.prepare('INSERT INTO reports (id, key_hash, policy_id, stay, low, high, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  const select = db.prepare('SELECT * FROM reports WHERE id = ?')
  const setActual = db.prepare('UPDATE reports SET actual_paid = ? WHERE id = ?')
  const remove = db.prepare('DELETE FROM reports WHERE id = ?')
  const purge = db.prepare('DELETE FROM reports WHERE created_at < ?')
  const outcomes = db.prepare(`SELECT COUNT(*) AS n,
      COALESCE(SUM(actual_paid BETWEEN low AND high), 0) AS inside,
      COALESCE(AVG(CASE WHEN actual_paid < low THEN low - actual_paid WHEN actual_paid > high THEN actual_paid - high ELSE 0 END), 0) AS miss
    FROM reports WHERE actual_paid IS NOT NULL`)

  const row = (rid: string) => select.get(rid) as unknown as Row | undefined
  const owns = (rid: string, key: string): boolean => {
    const r = row(rid)
    return !!r && timingSafeEqual(Buffer.from(r.key_hash), hash(key))
  }

  return {
    create(policyId: string, stay: Stay, low: number, high: number) {
      const rid = id(16)
      const key = id(24)
      insert.run(rid, hash(key), policyId, JSON.stringify(stay), low, high, new Date().toISOString())
      return { id: rid, key }
    },
    get(rid: string): Report | null {
      const r = row(rid)
      return r ? { id: r.id, policyId: r.policy_id, stay: JSON.parse(r.stay) as Stay, low: r.low, high: r.high, createdAt: r.created_at, actualPaid: r.actual_paid } : null
    },
    exists: (rid: string) => !!row(rid),
    owns,
    outcome: (rid: string, paid: number) => { setActual.run(paid, rid) },
    remove: (rid: string) => { remove.run(rid) },
    purgeOlderThan: (days: number) => Number(purge.run(new Date(Date.now() - days * 86_400_000).toISOString()).changes),
    accuracy() {
      const r = outcomes.get() as unknown as { n: number; inside: number; miss: number }
      return { reported: Number(r.n), insideRange: Number(r.inside), averageMiss: Math.round(Number(r.miss)) }
    },
    ping: () => { db.prepare('SELECT 1').get() },
    close: () => db.close(),
  }
}
export type Store = ReturnType<typeof openStore>
