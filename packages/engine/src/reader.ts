import { rupees } from './money.ts'
import { PolicySchema, type Policy } from './types.ts'
import { POLICIES } from './policies/index.ts'

export const normalise = (s: string): string => s.replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim()

export interface Found<T> { value: T; quote: string }
export interface ReadResult {
  known: Policy | null
  uin: string | null
  roomPct: Found<number> | null
  roomCap: Found<number> | null
  icuPct: Found<number> | null
  icuCap: Found<number> | null
  copay: Found<number> | null
  pedMonths: Found<number> | null
  proportionate: Found<'allExceptMedicines' | 'associated'> | null
  differentialExempt: Found<true> | null
  chars: number
}

const money = (s: string) => Number(s.replace(/,/g, ''))

/** The sentence-sized window around a match, always a verbatim slice of the normalised document. */
function around(text: string, start: number, end: number): string {
  const from = Math.max(0, start - 40)
  const a = text.indexOf(' ', from)
  const b = text.indexOf(' ', Math.min(text.length - 1, end + 30))
  return text.slice(from === 0 ? 0 : Math.min(a + 1, start), b === -1 ? text.length : b).trim()
}

function match(text: string, re: RegExp): { m: RegExpExecArray; quote: string } | null {
  const m = re.exec(text)
  return m ? { m, quote: around(text, m.index, m.index + m[0].length) } : null
}

const WORDS: Record<string, number> = { twelve: 12, 'twenty-four': 24, 'twenty four': 24, 'thirty-six': 36, 'thirty six': 36, 'forty-eight': 48, 'forty eight': 48 }

/** Finds candidate values. Every value carries the words it came from and stays a candidate until a person confirms it. */
export function readPolicyText(raw: string): ReadResult {
  const text = normalise(raw)
  const uin = /\b[A-Z]{6,7}\d{5}V\d{6}\b/.exec(text)?.[0] ?? null
  const known = POLICIES.find((p) => p.uin === uin) ?? null

  const pctOf = (subject: string) => match(text, new RegExp(`(?:${subject})[^.]{0,160}?(?:up ?to|not exceeding|maximum of|limit of)?\\s*(\\d{1,2}(?:\\.\\d{1,2})?) ?% of (?:the )?(?:sum insured|s\\.?i\\b)`, 'i'))
  const capAfter = (subject: string) => match(text, new RegExp(`(?:${subject})[^.]{0,160}?% of (?:the )?(?:sum insured|s\\.?i\\b)[^%]{0,40}?(?:max(?:imum)?)[^%\\d]{0,20}(\\d[\\d,]{2,9})`, 'i'))
  const num = (h: ReturnType<typeof match>): Found<number> | null => (h ? { value: Number(h.m[1]), quote: h.quote } : null)
  const cap = (h: ReturnType<typeof match>): Found<number> | null => (h ? { value: rupees(money(h.m[1]!)), quote: h.quote } : null)

  const ROOM = 'room rent|room charges|room -'
  const ICU = 'intensive care unit|icu charges|icu -'
  const copay = match(text, /co-?\s?pay(?:ment)?\s+of\s+(\d{1,2}(?:\.\d)?) ?%/i)
  const ped = match(text, /pre-? ?existing[^.]{0,220}?expiry of\s+(\d{2}|twelve|twenty[- ]four|thirty[- ]six|forty[- ]eight)\s*(?:\(\d{2}\)\s*)?months/i)
  const assoc = match(text, /proportionate deduction[^.]{0,40}associated? medical expenses|exception of \(a\) cost of pharmacy and consumables/i)
  const all = match(text, /all other expenses incurred at the hospital, with the exception of cost of medicines/i)
  const diff = match(text, /not\s+(?:be\s+)?appl(?:y|ied) in respect of (?:the )?hospitals which do not follow differential billing/i)
  const proportionate = assoc ? { value: 'associated' as const, quote: assoc.quote } : all ? { value: 'allExceptMedicines' as const, quote: all.quote } : null

  return {
    known, uin,
    roomPct: num(pctOf(ROOM)), roomCap: cap(capAfter(ROOM)),
    icuPct: num(pctOf(ICU)), icuCap: cap(capAfter(ICU)),
    copay: num(copay),
    pedMonths: ped ? { value: WORDS[ped.m[1]!.toLowerCase()] ?? Number(ped.m[1]), quote: ped.quote } : null,
    proportionate,
    differentialExempt: diff ? { value: true, quote: diff.quote } : null,
    chars: text.length,
  }
}

export interface Confirmed {
  name: string
  sumInsured: number
  roomPct: number | null
  roomCap: number | null
  icuPct: number | null
  icuCap: number | null
  copay: number | null
  pedMonths: number
  proportionate: 'none' | 'allExceptMedicines' | 'associated'
  differentialExempt: boolean
}

/** A person-confirmed policy. Values typed without a quote are marked as such in the clause text. */
export function policyFromConfirmed(c: Confirmed, r: ReadResult): Policy {
  const own = 'Entered by you. No clause was found for this in the document.'
  const clause = (ref: string, f: Found<unknown> | null, value: unknown) => ({ ref, quote: f && f.value === value ? f.quote : own })
  return PolicySchema.parse({
    id: 'uploaded', insurer: 'Your policy', product: c.name || 'Uploaded wording', uin: r.uin ?? '',
    source: { kind: 'uploaded', url: '', sha256: '', read: new Date().toISOString().slice(0, 10) },
    siOptions: [c.sumInsured],
    room: c.roomPct === null && c.roomCap === null ? null : { pctSI: c.roomPct, cap: c.roomCap, cite: 'room' },
    icu: c.icuPct === null && c.icuCap === null ? null : { pctSI: c.icuPct, cap: c.icuCap, cite: 'icu' },
    proportionate: c.proportionate === 'none' ? null : { scope: c.proportionate, icuTriggers: false, differentialExempt: c.differentialExempt, cite: 'proportionate' },
    copay: c.copay ? { pct: c.copay, cite: 'copay' } : null,
    zoneCopay: null, nonNetworkCopay: null, cataract: null, ambulance: null, nonMedical: null,
    waiting: { initialDays: 30, initialCite: 'initial', pedMonths: c.pedMonths, pedCite: 'ped', specific: {}, specificCite: 'specific', specificAccidentExempt: true },
    clauses: {
      room: clause('Room limit', r.roomPct ?? r.roomCap, r.roomPct ? c.roomPct : c.roomCap),
      icu: clause('ICU limit', r.icuPct ?? r.icuCap, r.icuPct ? c.icuPct : c.icuCap),
      proportionate: clause('Proportionate deduction', r.proportionate, c.proportionate),
      copay: clause('Co-payment', r.copay, c.copay),
      ped: clause('Pre-existing disease', r.pedMonths, c.pedMonths),
      initial: { ref: 'First 30 days', quote: 'Assumed: illness in the first 30 days is usually excluded. Check your wording.' },
      specific: { ref: 'Listed illnesses', quote: 'Not read. Check the specific waiting period list in your wording.' },
    },
    notModelled: ['Disease sub-limits', 'Specific waiting periods', 'Non-payable items', 'Zone and non-network co-payments', 'ICU-triggered deductions'],
    notes: ['You confirmed these values yourself. Anything Haq did not find is listed as not modelled.'],
  })
}
