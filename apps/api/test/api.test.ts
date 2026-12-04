import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { rupees, type Stay } from '@haq/engine'
import { buildApp } from '../src/app.ts'
import { openStore, type Store } from '../src/store.ts'

const stay: Stay = {
  sumInsured: rupees(500000), bonus: 0, used: 0, monthsCovered: 60, condition: 'general', ped: null, differentialBilling: null, inNetwork: null, zone: null,
  roomRate: rupees(8000), roomDays: 4, icuRate: 0, icuDays: 0, items: { doctor: rupees(40000), medicines: rupees(20000) },
}
let app: FastifyInstance
let store: Store
beforeEach(async () => {
  store = openStore(':memory:')
  app = await buildApp({ store, rateMax: 1000 })
})
afterEach(async () => {
  await app.close()
  store.close()
})
const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload })

describe('reading', () => {
  it('is healthy and lists policies', async () => {
    expect((await app.inject('/api/health')).json()).toEqual({ ok: true, policies: 5 })
    expect((await app.inject('/api/policies')).json()).toHaveLength(5)
    expect((await app.inject('/api/policies/nope')).statusCode).toBe(404)
  })
  it('plans, crash-tests and compares', async () => {
    const p = (await post('/api/plan', { policyId: 'arogya-digit', stay })).json()
    expect(p.low.familyPays).toBeLessThan(p.high.familyPays)
    expect(p.questions[0].key).toBe('differentialBilling')
    expect((await post('/api/compare', { stay })).json()).toHaveLength(5)
    expect((await post('/api/crash', { policyId: 'arogya-sbi', sumInsured: rupees(500000), monthsCovered: 60 })).json().searched).toBeGreaterThan(1000)
  })
  it('sends security headers', async () => {
    const h = (await app.inject('/api/health')).headers
    expect(h['content-security-policy']).toContain("default-src 'self'")
    expect(h['x-content-type-options']).toBe('nosniff')
  })
})

describe('bad input', () => {
  it.each([
    ['negative money', { policyId: 'arogya-digit', stay: { ...stay, roomRate: -1 } }],
    ['fractional paise', { policyId: 'arogya-digit', stay: { ...stay, roomRate: 1.5 } }],
    ['unknown condition', { policyId: 'arogya-digit', stay: { ...stay, condition: 'x' } }],
    ['absurd stay', { policyId: 'arogya-digit', stay: { ...stay, roomDays: 9999 } }],
    ['no policy', { stay }],
    ['no stay', { policyId: 'arogya-digit' }],
  ])('%s is a 400 with a reason', async (_n, body) => {
    const r = await post('/api/plan', body)
    expect(r.statusCode).toBe(400)
    expect(r.json().error).toBeTruthy()
  })
  it('refuses broken JSON, huge bodies and unknown routes', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/plan', headers: { 'content-type': 'application/json' }, payload: '{' })).statusCode).toBe(400)
    expect((await post('/api/plan', { x: 'a'.repeat(70_000) })).statusCode).toBe(413)
    expect((await app.inject('/api/none')).statusCode).toBe(404)
  })
  it('limits request rate', async () => {
    const small = await buildApp({ store, rateMax: 2 })
    await small.inject('/api/health')
    await small.inject('/api/health')
    expect((await small.inject('/api/health')).statusCode).toBe(429)
    await small.close()
  })
})

describe('reports', () => {
  const save = async () => (await post('/api/reports', { policyId: 'arogya-digit', stay })).json() as { id: string; key: string }
  it('saves, reads and hides the key', async () => {
    const { id, key } = await save()
    const r = await app.inject(`/api/reports/${id}`)
    expect(r.json().stay).toEqual(stay)
    expect(r.body).not.toContain(key)
  })
  it('only the owner can record an outcome or delete', async () => {
    const { id, key } = await save()
    const put = (auth?: string) => app.inject({ method: 'PUT', url: `/api/reports/${id}/outcome`, payload: { actualPaid: rupees(30000) }, headers: auth ? { authorization: auth } : {} })
    expect((await put()).statusCode).toBe(403)
    expect((await put('Bearer wrong')).statusCode).toBe(403)
    expect((await put(`Bearer ${key}`)).json().actualPaid).toBe(rupees(30000))
    expect((await app.inject({ method: 'DELETE', url: `/api/reports/${id}` })).statusCode).toBe(403)
    expect((await app.inject({ method: 'DELETE', url: `/api/reports/${id}`, headers: { authorization: `Bearer ${key}` } })).statusCode).toBe(204)
    expect((await app.inject(`/api/reports/${id}`)).statusCode).toBe(404)
  })
  it('scores predictions against what was really paid', async () => {
    expect((await app.inject('/api/accuracy')).json()).toEqual({ reported: 0, insideRange: 0, averageMiss: 0 })
    for (const paid of ['inside', 'outside']) {
      const { id, key } = await save()
      const r = store.get(id)!
      const actualPaid = paid === 'inside' ? r.low : r.high + 1000
      await app.inject({ method: 'PUT', url: `/api/reports/${id}/outcome`, payload: { actualPaid }, headers: { authorization: `Bearer ${key}` } })
    }
    expect((await app.inject('/api/accuracy')).json()).toEqual({ reported: 2, insideRange: 1, averageMiss: 500 })
  })
  it('purges old reports', async () => {
    const { id } = await save()
    expect(store.purgeOlderThan(1)).toBe(0)
    expect(store.purgeOlderThan(-1)).toBe(1)
    expect(store.get(id)).toBeNull()
  })
})
