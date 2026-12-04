/** All money is integer paise. Ratios stay exact as BigInt fractions until the single rounding step. */
export type Paise = number

export interface Ratio { n: bigint; d: bigint }
export const ONE: Ratio = { n: 1n, d: 1n }

export const rupees = (r: number): Paise => Math.round(r * 100)

/** Half-up, exact. Inputs must be safe non-negative integers. */
export function applyRatio(amount: Paise, r: Ratio): Paise {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new RangeError(`bad amount ${amount}`)
  if (r.d <= 0n || r.n < 0n) throw new RangeError('bad ratio')
  return Number((BigInt(amount) * r.n * 2n + r.d) / (r.d * 2n))
}

/** Percentages go to two decimals (22.5 -> 2250 basis points). */
export const pct = (amount: Paise, percent: number): Paise =>
  applyRatio(amount, { n: BigInt(Math.round(percent * 100)), d: 10000n })

export const ratioOf = (limit: Paise, actual: Paise): Ratio =>
  actual > limit ? { n: BigInt(limit), d: BigInt(actual) } : ONE

export const lowerOf = (a: Ratio, b: Ratio): Ratio => (a.n * b.d <= b.n * a.d ? a : b)

/** (daysA * a + daysB * b) / (daysA + daysB) */
export function weighted(a: Ratio, daysA: number, b: Ratio, daysB: number): Ratio {
  const A = BigInt(daysA), B = BigInt(daysB)
  if (A + B === 0n) return ONE
  return { n: A * a.n * b.d + B * b.n * a.d, d: (A + B) * a.d * b.d }
}

const RUPEES = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }) // built once: construction is the slow part
export const inr = (p: Paise): string => '₹' + RUPEES.format(Math.round(p / 100))
