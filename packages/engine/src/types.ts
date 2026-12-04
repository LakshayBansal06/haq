import { z } from 'zod'

export const CATS = ['nursing', 'doctor', 'ot', 'medicines', 'consumables', 'implants', 'diagnostics', 'ambulance', 'nonMedical', 'other'] as const
export type Cat = (typeof CATS)[number]

export const CONDITIONS = ['general', 'accident', 'cataract', 'hernia', 'gallstones', 'kidneyStones', 'hysterectomy', 'jointReplacement', 'cardiac', 'spine'] as const
export type Condition = (typeof CONDITIONS)[number]

const paise = z.int().min(0).max(1_000_000_000_00)
const cite = z.string().min(1)
const limit = z.object({ pctSI: z.number().positive().max(100).nullable(), cap: paise.nullable(), cite })

export const PolicySchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,60}$/),
  insurer: z.string().min(1).max(120),
  product: z.string().min(1).max(160),
  uin: z.string().max(40),
  source: z.object({
    kind: z.enum(['policy wording', 'prospectus', 'uploaded']),
    url: z.string(),
    sha256: z.string(),
    read: z.string(),
  }),
  siOptions: z.array(paise.min(1)).min(1).max(30),
  room: limit.nullable(),
  icu: limit.nullable(),
  proportionate: z.object({
    scope: z.enum(['allExceptMedicines', 'associated']),
    icuTriggers: z.boolean(),
    differentialExempt: z.boolean(),
    cite,
  }).nullable(),
  copay: z.object({ pct: z.number().min(0).max(100), cite }).nullable(),
  zoneCopay: z.object({
    options: z.array(z.object({ id: z.string().min(1), label: z.string().min(1), pct: z.number().min(0).max(100) })).min(1),
    skipAccident: z.boolean(),
    skipSublimit: z.boolean(),
    cite,
  }).nullable(),
  nonNetworkCopay: z.object({ pct: z.number().min(0).max(100), cite }).nullable(),
  cataract: z.object({ pctSI: z.number().positive().max(100), cap: paise.min(1), cite }).nullable(),
  ambulance: z.object({ cap: paise.nullable(), pctSI: z.number().nullable(), cite }).nullable(),
  nonMedical: z.object({ cite }).nullable(),
  waiting: z.object({
    initialDays: z.int().min(0).max(120),
    initialCite: cite,
    pedMonths: z.int().min(0).max(60),
    pedCite: cite,
    specific: z.partialRecord(z.enum(CONDITIONS), z.int().min(0).max(60)),
    specificCite: cite,
    specificAccidentExempt: z.boolean(),
  }),
  clauses: z.record(z.string(), z.object({ ref: z.string(), quote: z.string().min(8) })),
  notModelled: z.array(z.string()),
  notes: z.array(z.string()),
}).superRefine((p, ctx) => {
  const cites = [
    p.room?.cite, p.icu?.cite, p.proportionate?.cite, p.copay?.cite, p.zoneCopay?.cite, p.nonNetworkCopay?.cite,
    p.cataract?.cite, p.ambulance?.cite, p.nonMedical?.cite, p.waiting.initialCite, p.waiting.pedCite, p.waiting.specificCite,
  ]
  for (const c of cites) {
    if (c && !p.clauses[c]) ctx.addIssue({ code: 'custom', message: `clause "${c}" is cited but has no quote` })
  }
  for (const l of [p.room, p.icu]) {
    if (l && l.pctSI === null && l.cap === null) ctx.addIssue({ code: 'custom', message: 'a limit needs a percentage or a cap' })
  }
})
export type Policy = z.infer<typeof PolicySchema>

export const StaySchema = z.object({
  sumInsured: paise.min(1),
  bonus: paise,
  used: paise,
  monthsCovered: z.int().min(0).max(1200),
  condition: z.enum(CONDITIONS),
  /** null means the family does not know yet */
  ped: z.boolean().nullable(),
  differentialBilling: z.boolean().nullable(),
  inNetwork: z.boolean().nullable(),
  zone: z.string().max(40).nullable(),
  roomRate: paise.max(100_000_000),
  roomDays: z.int().min(0).max(120),
  icuRate: paise.max(100_000_000),
  icuDays: z.int().min(0).max(120),
  items: z.partialRecord(z.enum(CATS), paise),
})
export type Stay = z.infer<typeof StaySchema>

export interface Readings {
  ratioBasis: 'room' | 'roomAndNursing'
  consumables: 'separate' | 'medicine'
  mixedStay: 'lower' | 'weighted'
  copayOrder: 'capFirst' | 'copayFirst'
}
export interface Facts {
  ped: boolean
  differentialBilling: boolean
  inNetwork: boolean
  zone: string | null
}

export type Rule = 'waiting' | 'room' | 'icu' | 'proportionate' | 'nonMedical' | 'ambulance' | 'sublimit' | 'cap' | 'copay' | 'zoneCopay' | 'nonNetwork'
export interface Cut { rule: Rule; amount: number; cite: string | null }
export interface Line { key: 'room' | 'icu' | Cat; billed: number; payable: number; cuts: Cut[] }
export interface Result {
  billed: number
  insurerPays: number
  familyPays: number
  lines: Line[]
  after: Cut[]
  totals: Partial<Record<Rule, number>>
  ratio: number
}
