/**
 * Training load model.
 *
 * Cross-sport session load uses the session-RPE method (Foster et al., 1996;
 * Foster et al., 2001, "A new approach to monitoring exercise training"):
 *
 *   load = duration_minutes * RPE (1-10, CR-10 scale)
 *
 * It is deliberately sport-agnostic (works for a run, a swim, a strength
 * session or a bike ride alike), which is why it's the right common currency
 * for a *multi*-sport coach. When RPE isn't supplied (e.g. an auto-synced
 * watch activity with no post-session rating), we fall back to a heart-rate
 * based estimate modeled on Banister's TRIMP (Banister, 1991): intensity is
 * approximated from %HRR (heart-rate reserve) and mapped onto the same 1-10
 * scale so it stays comparable to sRPE entries.
 *
 * Fitness/fatigue/form use Coggan's Performance Manager Chart model
 * (as implemented in TrainingPeaks, derived from Banister's impulse-response
 * theory):
 *   CTL ("fitness")   = 42-day exponentially weighted moving average of daily load
 *   ATL ("fatigue")   = 7-day exponentially weighted moving average of daily load
 *   TSB ("form")      = yesterday's CTL - yesterday's ATL
 *
 * Injury-risk screening uses the Acute:Chronic Workload Ratio (ACWR)
 * (Gabbett, 2016, "The training-injury prevention paradox"):
 *   ACWR = acute load (last 7 days) / (chronic load (last 28 days) / 4)
 *   "Sweet spot" ~0.8-1.3, elevated risk climbs sharply above ~1.5.
 */

import type { Activity, TrainingLoadPoint } from "@strider2/shared";

const CTL_DAYS = 42;
const ATL_DAYS = 7;
const ACUTE_WINDOW_DAYS = 7;
const CHRONIC_WINDOW_DAYS = 28;

/** Default RPE assumed per sport when a session has HR but no perceived exertion. */
function estimateRpeFromHeartRate(activity: Activity, maxHr: number, restingHr: number): number {
  if (!activity.avgHeartRate) {
    // No HR either — fall back to a moderate default so the session still
    // contributes something to load rather than vanishing entirely.
    return 5;
  }
  const hrr = Math.max(maxHr - restingHr, 1);
  const pctHrr = Math.min(Math.max((activity.avgHeartRate - restingHr) / hrr, 0), 1);
  // Map %HRR (0-1) onto a 1-10 CR-10-like scale, roughly matching how
  // perceived exertion tracks %HRR in the Banister TRIMP literature.
  return Math.max(1, Math.round(pctHrr * 10));
}

export function loadForActivity(
  activity: Activity,
  athlete: { maxHeartRate?: number; restingHeartRate?: number }
): number {
  const durationMin = activity.durationSec / 60;
  const rpe =
    activity.rpe ??
    estimateRpeFromHeartRate(
      activity,
      athlete.maxHeartRate ?? 190,
      athlete.restingHeartRate ?? 60
    );
  return Math.round(durationMin * rpe);
}

/** Earliest calendar date among a set of activities, if any — the right lower bound for a PMC series. */
export function earliestActivityDate(activities: Activity[]): string | undefined {
  if (activities.length === 0) return undefined;
  return activities.reduce(
    (min, a) => (a.startTime.slice(0, 10) < min ? a.startTime.slice(0, 10) : min),
    activities[0].startTime.slice(0, 10)
  );
}

/** Sum activity loads onto their calendar date (local/ISO date, no time component). */
export function dailyLoadSeries(
  activities: Activity[],
  athlete: { maxHeartRate?: number; restingHeartRate?: number }
): Map<string, number> {
  const byDate = new Map<string, number>();
  for (const activity of activities) {
    const date = activity.startTime.slice(0, 10);
    const load = loadForActivity(activity, athlete);
    byDate.set(date, (byDate.get(date) ?? 0) + load);
  }
  return byDate;
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return isoDate(d);
}

/**
 * Build a daily Performance Manager Chart series between `startDate` and
 * `endDate` (inclusive), given a sparse map of date -> load.
 */
export function buildPmcSeries(
  dailyLoad: Map<string, number>,
  startDate: string,
  endDate: string
): TrainingLoadPoint[] {
  const ctlAlpha = 1 / CTL_DAYS;
  const atlAlpha = 1 / ATL_DAYS;

  const points: TrainingLoadPoint[] = [];
  let ctl = 0;
  let atl = 0;
  let prevCtl = 0;
  let prevAtl = 0;

  // Rolling windows for ACWR (simple sums, recomputed per day from the map —
  // cheap enough at daily-training-history scale).
  const dates: string[] = [];
  for (let d = startDate; d <= endDate; d = addDays(d, 1)) {
    dates.push(d);
  }

  for (const date of dates) {
    const today = dailyLoad.get(date) ?? 0;
    prevCtl = ctl;
    prevAtl = atl;
    ctl = ctl + ctlAlpha * (today - ctl);
    atl = atl + atlAlpha * (today - atl);
    const tsb = prevCtl - prevAtl;

    const acuteStart = addDays(date, -(ACUTE_WINDOW_DAYS - 1));
    const chronicStart = addDays(date, -(CHRONIC_WINDOW_DAYS - 1));
    let acuteSum = 0;
    let chronicSum = 0;
    for (let d = chronicStart; d <= date; d = addDays(d, 1)) {
      const v = dailyLoad.get(d) ?? 0;
      chronicSum += v;
      if (d >= acuteStart) acuteSum += v;
    }
    const chronicWeeklyAvg = chronicSum / (CHRONIC_WINDOW_DAYS / ACUTE_WINDOW_DAYS);
    const acwr = chronicWeeklyAvg > 0 ? acuteSum / chronicWeeklyAvg : undefined;

    points.push({
      date,
      dailyLoad: today,
      ctl: round1(ctl),
      atl: round1(atl),
      tsb: round1(tsb),
      acwr: acwr !== undefined ? round2(acwr) : undefined,
    });
  }

  return points;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export const LOAD_MODEL_CONSTANTS = {
  CTL_DAYS,
  ATL_DAYS,
  ACUTE_WINDOW_DAYS,
  CHRONIC_WINDOW_DAYS,
  ACWR_SWEET_SPOT: [0.8, 1.3] as const,
  ACWR_HIGH_RISK: 1.5,
};
