import { existsSync, readFileSync } from 'node:fs'
import Fastify, { type FastifyInstance } from 'fastify'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import fastifyStatic from '@fastify/static'
import { z } from 'zod'
import { POLICIES, PolicySchema, StaySchema, crashTest, plan, policyById, type Policy, type Stay } from '@haq/engine'
import type { Store } from './store.ts'

class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const Target = z.object({ policyId: z.string().max(60).optional(), policy: PolicySchema.optional() })
  .refine((t) => !!t.policyId !== !!t.policy, 'send policyId or policy, not both')
const PlanBody = z.intersection(Target, z.object({ stay: StaySchema }))
const CrashBody = z.intersection(Target, z.object({ sumInsured: z.int().min(1).max(100_000_000_000), monthsCovered: z.int().min(0).max(1200) }))
const StayBody = z.object({ stay: StaySchema })
const ReportBody = z.object({ policyId: z.string().max(60), stay: StaySchema })
const Outcome = z.object({ actualPaid: z.int().min(0).max(100_000_000_000) })
const Params = z.object({ id: z.string().regex(/^[\w-]{10,40}$/) })

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data)
  if (!r.success) throw new ApiError(400, r.error.issues.slice(0, 3).map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '))
  return r.data
}

function target(t: { policyId?: string | undefined; policy?: Policy | undefined }): Policy {
  const p = t.policy ?? policyById(t.policyId!)
  if (!p) throw new ApiError(404, 'No policy with that id')
  return p
}

const planned = (p: Policy, stay: Stay) => {
  const r = plan(p, stay)
  return { policyId: p.id, worlds: r.worlds, low: r.low.result, high: r.high.result, questions: r.questions, readings: r.readings }
}

export interface Options { store: Store; webDir?: string; benchFile?: string; rateMax?: number; logger?: boolean }

export async function buildApp(o: Options): Promise<FastifyInstance> {
  const app = Fastify({ logger: o.logger ? { redact: ['req.headers', 'req.remoteAddress'] } : false, bodyLimit: 64 * 1024, trustProxy: process.env['TRUST_PROXY'] === '1' })

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"], scriptSrc: ["'self'", "'wasm-unsafe-eval'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'", 'data:'], connectSrc: ["'self'"], workerSrc: ["'self'", 'blob:'], objectSrc: ["'none'"], frameAncestors: ["'none'"], upgradeInsecureRequests: null,
      },
    },
  })
  await app.register(rateLimit, { max: o.rateMax ?? 120, timeWindow: '1 minute', allowList: (req) => !req.url.startsWith('/api/') })

  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    const status = err instanceof ApiError ? err.status : (err.statusCode ?? 500)
    if (status >= 500) req.log.error(err)
    return reply.code(status).send({ error: status >= 500 ? 'Something broke on our side. Try again.' : err.message })
  })

  const requireOwner = (rid: string, auth: string | undefined) => {
    if (!o.store.exists(rid)) throw new ApiError(404, 'No report with that id')
    if (!auth?.startsWith('Bearer ') || !o.store.owns(rid, auth.slice(7))) throw new ApiError(403, 'Only the person who saved this report can change it')
  }

  app.get('/api/health', async () => {
    o.store.ping()
    return { ok: true, policies: POLICIES.length }
  })
  app.get('/api/policies', async () => POLICIES)
  app.get('/api/policies/:id', async (req) => target({ policyId: parse(z.object({ id: z.string() }), req.params).id }))

  app.post('/api/plan', async (req) => {
    const b = parse(PlanBody, req.body)
    return planned(target(b), b.stay)
  })
  app.post('/api/crash', async (req) => {
    const b = parse(CrashBody, req.body)
    return crashTest(target(b), { sumInsured: b.sumInsured, monthsCovered: b.monthsCovered })
  })
  app.post('/api/compare', async (req) => {
    const { stay } = parse(StayBody, req.body)
    return POLICIES.map((p) => planned(p, { ...stay, zone: null }))
  })

  app.post('/api/reports', async (req, reply) => {
    const b = parse(ReportBody, req.body)
    const p = target({ policyId: b.policyId })
    const r = plan(p, b.stay)
    return reply.code(201).send(o.store.create(p.id, b.stay, r.low.result.familyPays, r.high.result.familyPays))
  })
  app.get('/api/reports/:id', async (req) => {
    const r = o.store.get(parse(Params, req.params).id)
    if (!r) throw new ApiError(404, 'No report with that id')
    return r
  })
  app.put('/api/reports/:id/outcome', async (req) => {
    const { id } = parse(Params, req.params)
    requireOwner(id, req.headers.authorization)
    o.store.outcome(id, parse(Outcome, req.body).actualPaid)
    return o.store.get(id)
  })
  app.delete('/api/reports/:id', async (req, reply) => {
    const { id } = parse(Params, req.params)
    requireOwner(id, req.headers.authorization)
    o.store.remove(id)
    return reply.code(204).send()
  })

  app.get('/api/accuracy', async () => o.store.accuracy())
  app.get('/api/bench', async () => {
    if (!o.benchFile || !existsSync(o.benchFile)) throw new ApiError(404, 'The benchmark has not been run')
    return JSON.parse(readFileSync(o.benchFile, 'utf8')) as unknown
  })

  if (o.webDir && existsSync(o.webDir)) await app.register(fastifyStatic, { root: o.webDir, maxAge: '1h', preCompressed: true, setHeaders: (res, path) => { if (path.includes('index.html')) res.header('cache-control', 'no-cache') } })
  app.setNotFoundHandler((req, reply) => {
    const page = req.method === 'GET' && !req.url.startsWith('/api/') && !/\.\w+$/.test(req.url.split('?')[0]!)
    if (page && o.webDir && existsSync(o.webDir)) return reply.sendFile('index.html', { maxAge: 0 })
    return reply.code(404).send({ error: 'Not found' })
  })
  return app
}
