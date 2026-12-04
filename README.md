# Haq

Crash-tests Indian health insurance policies. Haq runs a policy's wording through thousands of hospital stays, finds the ones that cost the family most, and names the clause behind every rupee.

On one ₹2,00,000 bill, two published wordings both called Arogya Sanjeevani leave the family paying ₹49,188 and ₹75,906. The deduction clause differs.

## What it does

| Screen | What you get |
|---|---|
| Crash test | Every stay in a bounded set is run. Reports the hardest-hit stay, the largest cut by each clause, and what each extra ₹1 of room rent really costs |
| Plan a stay | A range, not a guess: every open fact and every defensible reading of the wording is run |
| Ask this first | The one question whose answer narrows that range most |
| Where the wording is unclear | Each ambiguous phrase, with its value in rupees on your bill |
| Same bill, five policies | Your stay on five real wordings. Not a ranking |
| Read my policy | Reads your PDF on your device, quotes the words it found, waits for you to confirm |
| Proof | Every check passed, and every one still missing |

English and Hindi. No language model calculates or reads anything.

## Run

Needs Node 24 or newer. Python 3 is needed only for the benchmark.

```
npm install
npm run build
npm start
```

Open http://127.0.0.1:8787. For development, run `npm run dev:api` and `npm run dev:web` in two terminals.

`npm run check` runs the type check, tests, benchmark and build.

Settings: `PORT`, `HOST`, `HAQ_DB` (database file), `TRUST_PROXY=1` (only behind a proxy you control), `PYTHON` (interpreter for the benchmark).

## How it is built

- `packages/engine`: the rules. Pure TypeScript, integer paise, exact fractions, one rounding step.
- `apps/api`: Fastify and SQLite. Saved reports hold numbers only and are deleted after 180 days.
- `apps/web`: React and Vite. Calculations run in the browser with the same engine.
- `bench`: hand-worked scenarios, and a second implementation in Python compared on 20,000 random stays.
- `scripts/verify-quotes.ts`: checks every clause quote against its source document.
- `scripts/look.mjs`, `scripts/flow.mjs`, `scripts/dash.mjs`, `scripts/quality.mjs`: browser checks of layout, user flows, the dashboard, and still mode, print, keyboard, contrast in all four themes and speed.

## Limits

- No insurance professional has reviewed the rules. No real settlement has been compared.
- The five wordings come from the insurers' or a bank's website, read on 2 December 2026. Three are prospectuses and three carry 2019 to 2021 product codes, so a current policy may differ.
- Crash-test bills are illustrative, not price data. "Worst" means worst in the searched set.
- IRDAI's 2020 rules on proportionate deduction may or may not still apply. Haq follows each policy's own words.
- The Python check was written by the same author as the engine. It catches coding slips, not a shared misreading of a clause.
- Each policy lists what is not modelled. Scanned PDFs are not read.

Information, not legal or insurance advice.
