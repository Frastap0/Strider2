# Research basis (v1)

Strider2's plan generation and adaptation logic is built on well-established
training-science heuristics rather than a from-scratch model. This is a
deliberate v1 choice: encode the field's consensus rules of thumb clearly and
transparently (with citations, in code) before reaching for anything
learned/personalized.

## Load model

- **Session-RPE method** (Foster et al., 1996; Foster et al., 2001, *"A new
  approach to monitoring exercise training"*, J Strength Cond Res): session
  load = duration (min) × RPE (1–10, CR-10 scale). Cross-sport by
  construction, which is why it's the common currency across running,
  cycling, swimming, and strength in this app.
- **Banister impulse-response / TRIMP** (Banister, 1991): the basis for
  estimating an RPE-equivalent from heart-rate data (%HRR) when a session has
  no explicit perceived-exertion rating, and the theoretical basis for the
  fitness/fatigue model below.

> Note: values are in session-RPE arbitrary units (AU), not power-based TSS —
> don't directly compare the numbers in this app to TrainingPeaks' TSS-based
> CTL/ATL, which use a different scale.

## Fitness, fatigue, form (Performance Manager Chart)

Coggan's PMC model, as implemented in TrainingPeaks and widely used in
endurance coaching, derived from Banister's impulse-response theory:

- **CTL** ("fitness"): 42-day exponentially weighted moving average of daily load.
- **ATL** ("fatigue"): 7-day exponentially weighted moving average of daily load.
- **TSB** ("form") = yesterday's CTL − yesterday's ATL.

## Injury-risk screening

- **Acute:Chronic Workload Ratio** (Gabbett, 2016, *"The training-injury
  prevention paradox: should athletes be training smarter and harder?"*, Br J
  Sports Med): ACWR = last-7-days load ÷ (last-28-days load ÷ 4). A ratio in
  ~0.8–1.3 is the commonly cited "sweet spot"; risk climbs sharply above
  ~1.5. (The ACWR literature has since been debated — e.g. concerns about
  mathematical coupling between acute and chronic windows — so this is used
  here as one signal among several, not a sole gatekeeper.)

## Periodization structure

- **Linear periodization** (Bompa & Haff, *Periodization: Theory and
  Methodology of Training*): base → build → peak → taper → race phases, each
  with a distinct volume/intensity emphasis.
- **Step-loading / cutback weeks**: volume ramps ~5–8%/week with an
  every-4th-week ~30% reduction, a standard way to manage progressive
  overload while limiting overtraining/injury risk.
- **Polarized intensity distribution** (Seiler, 2010, *"What is best practice
  for training intensity and duration distribution in endurance athletes?"*):
  roughly 80% low-intensity / 20% moderate-to-high intensity training,
  reflected in the base/build/peak weekly templates.
- **Tapering** (Mujika & Padilla, 2003, *"Scientific bases for
  precompetition tapering strategies"*): 40–60% volume reduction over 1–3
  weeks pre-event while intensity is largely preserved.

## What v1 deliberately does *not* do (ideas for v2+)

- No individualized physiological modeling (e.g. fitting an athlete-specific
  Banister impulse-response model to their actual performance history).
- No HRV/sleep/resting-HR-informed daily readiness — the adaptation engine
  currently reacts to TSB/ACWR/adherence only, on each sync, not a
  continuous daily readiness score.
- No sport-specific power/pace-zone TSS (e.g. FTP-based cycling TSS,
  threshold-pace-based running load) — session-RPE was chosen deliberately
  as the simplest thing that works uniformly across sports; a v2 could blend
  in zone-based load per sport when that data is available (e.g. from a
  power meter) for more precision.
- No machine-learned adaptation — the adaptation engine is an explicit,
  auditable rule set (see `apps/api/src/training/adaptationEngine.ts`),
  intentionally so a coach or athlete can see exactly why the plan changed.
