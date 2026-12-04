# Haq: a crash lab for health insurance

## Concept
The policy is a prism. A hospital bill enters as one beam of white light; the wording splits it into what the insurer pays (teal) and what the family pays (coral), each beam as wide as its real share. Every other screen is calm data on glass cards: dark ink navy by default, lit only where a number matters.

The direction came from a Google Stitch project made for Haq (dark navy-teal base, coral for family costs, amber for unknowns, a glass prism centrepiece, a light studio version). Stitch designs flat screens; the 3D prism (three.js: transmission glass with dispersion, studio environment, bloom, sparks along the beams) is built here in `src/impact/prism.gl.ts`. Earlier designs are kept in `backup/`.

## Editorial rules (the anti-template pass)
- The prism fills the opening behind the headline; its figures sit on the beams like engraving, not in boxes. Phones see the claim first, then the glass in its own frame.
- Cards only hold live data: the estimate, ledgers, the dashboard tiles, the comparison table. Story sections are open, set in large type, divided by rules. One section (the rent multiplier) is a band in the opposite light.
- No figure-card rows, no chapter numbers, no dot-pill labels. Big numbers live inside sentences (the story highlights its own figures) or in a ruled strip (Crash).
- Monospace only for chart ticks and figures; labels and table heads read in the body face, sentence case.
- One clear first step: Check my own policy (upload), with Plan and Compare as the other two ways in.
- The original bill-to-light drawing (`src/impact/BillLight.tsx`) is the brand picture: a discharge bill whose total becomes the beam the prism splits.
- The theme follows the device until someone chooses (light studio by day, Night otherwise), with no flash of the wrong one on load.

## Customisation
The person chooses, and the choice is kept on their device only (`haq.prefs`, never health data):
- **Theme:** Night (default, ink navy with mint), Midnight (black with amber), Daylight (light studio), Sand. Theme ids stay monsoon, midnight, daylight, sand.
- **Accent:** the theme's own, lime, aqua, amber or silver.
- **Motion:** full, calm (60% slower) or off. The device's own reduced-motion setting always wins.
- **Spacing, text size, corners, and the header: labels or icons only.**
- **Dashboard:** 13 tiles to move (drag or arrow keys), resize (drag the edge, or buttons), hide and add back, plus three ready layouts.

## Fixed meanings in every theme
`--paid` is always the insurer. Hatched `--cut` is always the family. `--maybe` striped with `--cut` is what is not yet known. Every theme's text passes WCAG AA, and is checked by `scripts/quality.mjs`.

## Type
Bricolage Grotesque for headlines (wide, characterful), Hanken Grotesk for reading, JetBrains Mono for small figures and labels (Geist was dropped as one of the faces every generated site now uses), Anek for Devanagari. Hindi headings get more line height and smaller sizes.

## Motion
Tokens: micro 150ms, UI 320ms, scenes 500 to 1100ms, all multiplied by `--k` (1, or 1.6 when calm). Easings: `settle`, `cutcurve`, `press`.
- Opening: the beam reaches the prism and splits, once per session, skippable, replayable; then the prism floats and follows the pointer. Off screen it stops drawing; on phones it draws at 30 frames a second. Without WebGL, in still mode or in print, a drawn prism with the same three figures stands in.
- Entrances move but never hide: text and tiles slide in already visible, so a throttled or captured page is always complete.
- Page changes: a film cut (the new page opens from a slit), through React `ViewTransition`, with the headline number carried across.
- Sections enter only after the reader starts scrolling and only below the fold, so print and full-page captures are always complete.
- Dashboard tiles glide to new places (FLIP), never jump.

## The cinematic layer, and where it came from
Studied on Awwwards (Sites of the Day and the web-interactive collection): Serif Health, Walton "Where Opportunity Takes Root", Polpharma Biologics, Huxley, Threejspunk, Aura Underground. Nothing was copied; these are the techniques taken, each rebuilt for this product's own subject (a claim breaking against a policy):
- One physical object as the hero: a glass pane (transmission material) that the bill hits and cracks, with bloom, film grain and a slight colour split in a single grade pass. Grain lives only inside the opening scene.
- Instrument readouts around the scene: test number, room rate against limit, phase light, in a monospace voice. Corner brackets frame it like a viewfinder.
- Hover a block in the 3D scene to see which line of the bill it is and who pays it, with the clause.
- Scroll-lit story text, a running ticker of real engine figures (pausable), numbered chapters, a giant wordmark in the footer, buttons that lean toward a fine pointer, smooth wheel scrolling on desktop only.
- Every number still comes from the engine; every word from i18n in English and Hindi. Without WebGL, with reduced motion, on Save-Data or in print, the drawn stacks and the full text are there.

## Budgets, measured on an emulated phone with a 4x slower CPU and slow network
Home JS on first load: 143.2 KB gzip (limit 180); GSAP (44.5 KB) loads only when its scene is a screen away. Lazy 3D 143 KB (three 134.9 plus the prism scene 8.3, limit 300). Final quality run on an emulated phone, 4x slower CPU, slow network: LCP 2.48 to 2.56s (this machine measured the older build at 3.1 to 3.7s the same day, so treat LCP as needing a quiet machine), CLS at most 0.016, slowest interaction Home 96ms, Crash 112ms, Plan 128ms (limit 200).

Performance notes:
- The rupee formatter is built once (building it per call cost 120ms per keystroke on Plan).
- Language lives in its own context (`useWords`), so labels, the header and results do not re-render when a form value changes. Only components that need the stay read `useApp`.
- On Plan the form updates at once; the estimate follows from a deferred copy, and the whole panel under it is one memoised component, so a keystroke redraws only the form.
- GSAP is fetched only when a scene is within a screen of the viewport, never during first load.
- Ladder bars and ledger flows animate their size only on desktop pointers; on touch they update at once. The footer skips rendering until it nears the screen.
- Measuring: the browser runner's own tab is parked on about:blank before speed runs, or Home's 3D scene in that tab shares the CPU being measured. Init scripts from the driver run in an isolated world, so page flags cannot be set that way.
