import { rupees } from '../money.ts'
import { PolicySchema, type Policy } from '../types.ts'

const lakh = (n: number) => rupees(n * 100_000)
const READ = '2026-12-02'

const arogyaWaiting = (joint: number): Policy['waiting']['specific'] => ({
  cataract: 24, hernia: 24, gallstones: 24, kidneyStones: 24, hysterectomy: 24, spine: 24, jointReplacement: joint,
})

const arogyaClauses = {
  ambulance: { ref: 'Other expenses', quote: 'Expenses incurred on road Ambulance subject to a maximum of Rs.2000/- per hospitalisation' },
  cataract: { ref: 'Cataract Treatment', quote: 'whichever is lower, per each eye in one policy year' },
  initial: { ref: 'Excl03', quote: 'Expenses related to the treatment of any illness within 30 days from the first policy commencement date shall be excluded except claims arising due to an accident' },
  copay: { ref: 'Co-payment', quote: 'Each and every claim under the Policy shall be subject to a Co-payment of 5% applicable to claim amount admissible and payable as per the terms and conditions of the Policy' },
  nonMedical: { ref: 'Annexure A, List I', quote: 'The expenses that are not covered in this policy are placed under List-I of Annexure-A' },
}

const arogyaLimits = {
  room: { pctSI: 2, cap: rupees(5000), cite: 'room' },
  icu: { pctSI: 5, cap: rupees(10000), cite: 'icu' },
  copay: { pct: 5, cite: 'copay' },
  zoneCopay: null,
  nonNetworkCopay: null,
  cataract: { pctSI: 25, cap: rupees(40000), cite: 'cataract' },
  ambulance: { cap: rupees(2000), pctSI: null, cite: 'ambulance' },
  nonMedical: { cite: 'nonMedical' },
  siOptions: [lakh(1), lakh(2), lakh(3), lakh(4), lakh(5), lakh(10)],
}

const arogyaNotModelled = ['Pre- and post-hospitalisation bills', 'AYUSH treatment', 'Listed modern procedures capped at 50% of the sum insured', 'Portability credit against waiting periods']

const raw: Policy[] = [
  {
    ...arogyaLimits,
    id: 'arogya-digit',
    insurer: 'Go Digit',
    product: 'Arogya Sanjeevani',
    uin: 'GODHLIP24179V022324',
    source: { kind: 'policy wording', url: 'https://www.godigit.com/content/dam/godigit/directportal/en/downloads/health/policy-wordings-arogya-sanjeevani-policy-go-digit.pdf', sha256: '70ec4e51cf03a49c', read: READ },
    proportionate: { scope: 'associated', icuTriggers: true, differentialExempt: true, cite: 'proportionate' },
    waiting: { initialDays: 30, initialCite: 'initial', pedMonths: 36, pedCite: 'ped', specific: arogyaWaiting(36), specificCite: 'specific', specificAccidentExempt: true },
    clauses: {
      ...arogyaClauses,
      room: { ref: 'I.1(i)', quote: 'Room Rent, Boarding, Nursing Expenses as provided by the Hospital / Nursing Home up to 2% of the sum insured subject to maximum of Rs.5000 /-, per day' },
      icu: { ref: 'I.1(ii)', quote: 'Intensive Care Unit (ICU)/ Intensive Cardiac Care Unit (ICCU) expenses up to 5% of sum insured subject to maximum of Rs. 10,000/- per day' },
      proportionate: { ref: 'I.1 Notes 2-3', quote: 'with the exception of (a) cost of pharmacy and consumables, (b) cost of implants and medical devices, (c) cost of diagnostics, shall be effected in the same proportion as the admissible rate per day bears to the actual rate per day of Room Rent/ICU/ICCU charges' },
      differential: { ref: 'I.1 Note 3', quote: 'Proportionate deductions will not apply in respect of the hospitals which do not follow differential billing' },
      ped: { ref: 'Excl01', quote: 'excluded until the expiry of 36months of continuous coverage after the date of inception of the first policy with us' },
      specific: { ref: 'Excl02', quote: 'excluded until the expiry of 24/36 months of continuous coverage' },
    },
    notModelled: arogyaNotModelled,
    notes: [],
  },
  {
    ...arogyaLimits,
    id: 'arogya-sbi',
    insurer: 'SBI General',
    product: 'Arogya Sanjeevani',
    uin: 'SBIHLIP20180V011920',
    source: { kind: 'policy wording', url: 'https://content.sbigeneral.in/uploads/17e307c5769542a8b05d3f969bcbd9a6.pdf', sha256: '2317ab75065bd0eb', read: READ },
    proportionate: { scope: 'allExceptMedicines', icuTriggers: true, differentialExempt: false, cite: 'proportionate' },
    waiting: { initialDays: 30, initialCite: 'initial', pedMonths: 48, pedCite: 'ped', specific: arogyaWaiting(48), specificCite: 'specific', specificAccidentExempt: true },
    clauses: {
      ...arogyaClauses,
      room: { ref: '4.1(i)', quote: 'Room Rent, Boarding, Nursing Expenses as provided by the Hospital / Nursing Home up to 2% of the sum insured subject to maximum of Rs.5000/ per day' },
      icu: { ref: '4.1(ii)', quote: 'Intensive Care Unit (ICU) / Intensive Cardiac Care Unit (ICCU) expenses up to 5% of sum insured subject to maximum of Rs.10,000/- per day' },
      proportionate: { ref: '4.1 Note 2', quote: 'with the exception of cost of medicines, shall be effected in the same proportion as the admissible rate per day bears to the actual rate per day of Room Rent/ ICU/ICCU charges' },
      ped: { ref: '6.1', quote: 'be excluded until the expiry of 48 months of continuous coverage' },
      specific: { ref: '6.3', quote: 'excluded until the expiry of 24/48 months of continuous coverage' },
    },
    notModelled: arogyaNotModelled,
    notes: ['This wording carries a 2019-20 UIN. Your renewed schedule may differ; IRDAI capped pre-existing waiting at 36 months from April 2024.'],
  },
  {
    ...arogyaLimits,
    id: 'arogya-abhi',
    insurer: 'Aditya Birla Health',
    product: 'Arogya Sanjeevani',
    uin: 'ADIHLIP20170V011920',
    source: { kind: 'prospectus', url: 'https://www.adityabirlahealthinsurance.com/assets/PDF/20250630T055903.pdf', sha256: '629d993d523e724e', read: READ },
    proportionate: { scope: 'allExceptMedicines', icuTriggers: true, differentialExempt: false, cite: 'proportionate' },
    waiting: { initialDays: 30, initialCite: 'initial', pedMonths: 36, pedCite: 'ped', specific: arogyaWaiting(36), specificCite: 'specific', specificAccidentExempt: true },
    clauses: {
      ...arogyaClauses,
      room: { ref: '1(i)', quote: 'Room Rent, Boarding, Nursing Expenses as provided by the Hospital / Nursing Home up to 2% of the sum insured subject to maximum of Rs.5000/-, per day' },
      icu: { ref: '1(ii)', quote: 'Intensive Care Unit (ICU) / Intensive Cardiac Care Unit (ICCU) expenses up to 5% of sum insured subject to maximum of Rs. 10,000/- per day' },
      proportionate: { ref: '1 Note 2', quote: 'with the exception of cost of medicines, shall be effected in the same proportion as the admissible rate per day bears to the actual rate per day of Room Rent / lCU / ICCU charges' },
      ped: { ref: 'Excl01', quote: 'shall be excluded until the expiry of 36 months of continuous coverage after the date of inception of the first policy with Us' },
      specific: { ref: 'Excl02', quote: 'excluded until the expiry of 24/36 months of continuous coverage' },
    },
    notModelled: arogyaNotModelled,
    notes: ['Read from the prospectus. The policy document prevails where they differ.'],
  },
  {
    id: 'nia-floater',
    insurer: 'New India Assurance',
    product: 'Floater Mediclaim',
    uin: 'NIAHLIP25039V082425',
    source: { kind: 'prospectus', url: 'https://newindia.co.in/assets/docs/know-more/health/floater-mediclaim-policy/Prospectus%20New%20India%20Floater%20Mediclaim%20long%20term%20wef%2001%2010%202024.pdf', sha256: '6ccf3d3b80b0ee42', read: READ },
    siOptions: [lakh(2), lakh(3), lakh(5), lakh(8), lakh(10), lakh(12), lakh(15)],
    room: { pctSI: 1, cap: null, cite: 'room' },
    icu: { pctSI: 2, cap: null, cite: 'icu' },
    proportionate: { scope: 'associated', icuTriggers: false, differentialExempt: true, cite: 'proportionate' },
    copay: null,
    zoneCopay: {
      options: [{ id: 'same', label: 'Treated in the zone you pay for', pct: 0 }, { id: 'z2z1', label: 'Zone 2 premium, treated in Zone 1', pct: 20 }],
      skipAccident: true, skipSublimit: true, cite: 'zone',
    },
    nonNetworkCopay: null,
    cataract: { pctSI: 10, cap: rupees(50000), cite: 'cataract' },
    ambulance: { cap: null, pctSI: 1, cite: 'ambulance' },
    nonMedical: { cite: 'nonMedical' },
    waiting: {
      initialDays: 30, initialCite: 'initial', pedMonths: 36, pedCite: 'ped',
      specific: { cataract: 24, hernia: 24, gallstones: 24, kidneyStones: 24, hysterectomy: 24, spine: 24, jointReplacement: 36, cardiac: 3 },
      specificCite: 'specific', specificAccidentExempt: true,
    },
    clauses: {
      room: { ref: 'Q6(a)', quote: 'not exceeding 1% of the Sum Insured per day' },
      icu: { ref: 'Q6(b)', quote: 'Intensive Care Unit (ICU) / Intensive Cardiac Care Unit (ICCU), Intensivist charges, Monitor and Pulse Oxymeter expenses, not exceeding 2% of the Sum Insured per day' },
      proportionate: { ref: 'Q6(g)', quote: 'Proportionate Deduction is applicable on the Associate Medical Expenses, if the Insured Person opts for a higher Room than his eligible category' },
      differential: { ref: 'Q6(g)', quote: 'Proportionate Deduction shall also not be applied in respect of Hospitals which do not follow differential billing' },
      zone: { ref: 'Q35', quote: 'The condition of 20% Co-payment will be applicable, if the insured Person from zone 2, gets treated in zone 1' },
      cataract: { ref: 'Limit on payment for cataract', quote: 'each eye shall not exceed 10% of the Sum Insured or Rs. 50,000, whichever is less' },
      ambulance: { ref: 'Ambulance charges', quote: 'We will pay You the charges for Ambulance services not exceeding 1% of the Sum Insured per Insured event' },
      nonMedical: { ref: 'Optional cover IV', quote: 'items listed in Annexure II (List 1) of the Policy clause shall become payable up to Rs. 15,000/- in a policy period' },
      initial: { ref: 'Excl03', quote: 'Expenses related to the treatment of any illness within 30 days from the first policy commencement date shall be excluded except claims arising due to an accident' },
      ped: { ref: 'Excl01', quote: 'shall be excluded until the expiry of 36 months of continuous coverage after the date of inception of the first policy with us' },
      specific: { ref: 'Excl02', quote: 'shall be excluded until the expiry of Ninety Days / 24 / 36 months of continuous coverage' },
    },
    notModelled: ['Optional covers (no proportionate deduction, maternity, extra cataract limit, non-medical items)', 'Pre- and post-hospitalisation bills', 'Sub-limited modern and genetic treatments', 'Organ donor expenses'],
    notes: ['Read from the prospectus. The policy document prevails where they differ.', 'Hysterectomy is treated as 24 months because the listed uterine conditions carry 24 months.'],
  },
  {
    id: 'national-parivar-plus-a',
    insurer: 'National Insurance',
    product: 'Parivar Mediclaim Plus, Plan A',
    uin: 'NICHLIP21151V022021',
    source: { kind: 'prospectus', url: 'https://bankofbaroda.bank.in/-/media/Project/BOB/CountryWebsites/India/pdfs/npmpp-prospectus-09-14.pdf', sha256: '5f0f084bc1eef7c6', read: READ },
    siOptions: [lakh(6), lakh(7), lakh(8), lakh(9), lakh(10)],
    room: { pctSI: 1, cap: null, cite: 'room' },
    icu: { pctSI: 2, cap: null, cite: 'icu' },
    proportionate: null,
    copay: null,
    zoneCopay: {
      options: [
        { id: 'same', label: 'Treated in the zone you pay for, or a cheaper one', pct: 0 },
        { id: '2-1', label: 'Zone II premium, treated in Zone I', pct: 5 },
        { id: '3-2', label: 'Zone III premium, treated in Zone II', pct: 7.5 },
        { id: '4-3', label: 'Zone IV premium, treated in Zone III', pct: 10 },
        { id: '3-1', label: 'Zone III premium, treated in Zone I', pct: 12.5 },
        { id: '4-2', label: 'Zone IV premium, treated in Zone II', pct: 17.5 },
        { id: '4-1', label: 'Zone IV premium, treated in Zone I', pct: 22.5 },
      ],
      skipAccident: false, skipSublimit: false, cite: 'zone',
    },
    nonNetworkCopay: { pct: 10, cite: 'network' },
    cataract: { pctSI: 15, cap: rupees(60000), cite: 'cataract' },
    ambulance: { cap: rupees(2500), pctSI: null, cite: 'ambulance' },
    nonMedical: { cite: 'nonMedical' },
    waiting: {
      initialDays: 30, initialCite: 'initial', pedMonths: 36, pedCite: 'ped',
      specific: { cataract: 24, hernia: 24, gallstones: 24, kidneyStones: 24, hysterectomy: 24, spine: 24, jointReplacement: 48, cardiac: 3 },
      specificCite: 'specific', specificAccidentExempt: true,
    },
    clauses: {
      room: { ref: 'Table of Benefits', quote: 'Room - Up to 1% of SI or actual' },
      icu: { ref: 'Table of Benefits', quote: 'ICU - Up to 2% of SI or actual' },
      zone: { ref: '5.3.7', quote: 'Availing treatment in Zone I will be subject to a copayment of 22.5%' },
      network: { ref: '5.3.8', quote: 'For policies under Plan A, claims where treatment is undergone in a non-network provider shall be subject to co payment of 10%' },
      cataract: { ref: 'Table of Benefits', quote: 'Up to 15% of SI or INR 60,000 whichever' },
      ambulance: { ref: 'Table of Benefits', quote: 'Up to INR 2,500' },
      nonMedical: { ref: 'Note to 1.2', quote: 'The expenses that are not covered in this policy are placed under List-l of Appendix-IV of the Policy' },
      initial: { ref: 'Excl 03', quote: 'Expenses related to the treatment of any illness within thirty (30) days from the first policy commencement date shall be' },
      ped: { ref: 'Excl 01', quote: 'expiry of thirty six (36) months of continuous coverage after the date of inception of the first policy with us' },
      specific: { ref: '4.2(f)', quote: 'Following diseases even if pre-existing shall be covered after four years of continuous cover from the inception of the policy' },
    },
    notModelled: ['Daily hospital cash benefit', 'Package rates at preferred providers, where room limits do not apply', 'Pre- and post-hospitalisation bills', 'Optional covers'],
    notes: ['Read from the prospectus. The policy document prevails where they differ.', 'No proportionate-deduction clause was found in this prospectus, so none is applied.', 'This prospectus carries a 2020-21 UIN.'],
  },
]

export const POLICIES: Policy[] = raw.map((p) => PolicySchema.parse(p))
export const policyById = (id: string): Policy | undefined => POLICIES.find((p) => p.id === id)
