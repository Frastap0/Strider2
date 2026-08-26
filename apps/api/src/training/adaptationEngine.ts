/**
 * Adaptation engine.
 *
 * On every sync, this:
 *  1. Matches newly-synced activities to the plan's prescribed workouts, so
 *     the UI can show completed / missed sessions.
 *  2. Re-evaluates the athlete's current state (fatigue via TSB, injury risk
 *     via ACWR, and adherence vs the prescribed weekly load) and, when a rule
 *     fires, regenerates the *not-yet-started* portion of the plan with an
 *     adjusted progression rather than blindly marching forward.
 *
 * Rules (each grounded in the same literature as the plan generator):
 *  - ACWR > 1.5 ("high risk" per Gabbett, 2016) -> cut next weeks' target load.
 *  - TSB below -25 (rule-of-thumb "grey zone"/overreaching threshold commonly
 *    used alongside Coggan's PMC model) -> cut next weeks' target load.
 *  - Completed load < 60% of prescribed for the last finished week -> treat as
 *    missed training (illness, travel, life) and reduce the upcoming ramp
 *    instead of compounding an already-missed block on top of a higher target.
 *  - Completed load > 115% of prescribed with healthy TSB and ACWR in range ->
 *    the athlete is absorbing training well; allow a slightly steeper ramp.
 *
 * This is intentionally simple and rule-based for v1 — see
 * docs/RESEARCH_NOTES.md for where a learned/personalized model would slot in.
 */

import type {
  Activity,
  AdaptationEvent,
  AthleteProfile,
  PlanWeek,
  TrainingPlan,
} from "@strider2/shared";
import { buildPmcSeries, dailyLoadSeries, earliestActivityDate, LOAD_MODEL_CONSTANTS } from "./load.js";
import { buildWeekWorkouts } from "./planGenerator.js";

const OVERREACHED_TSB_THRESHOLD = -25;
const MISSED_WEEK_THRESHOLD = 0.6;
const AHEAD_OF_PLAN_THRESHOLD = 1.15;

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

let eventCounter = 0;
function nextEventId(): string {
  eventCounter += 1;
  return `evt_${Date.now().toString(36)}_${eventCounter}`;
}

/** Mark plan workouts completed/missed based on synced activities. */
export function matchActivitiesToPlan(plan: TrainingPlan, activities: Activity[], today: string): TrainingPlan {
  const activitiesByDateSport = new Map<string, Activity[]>();
  for (const a of activities) {
    const key = `${a.startTime.slice(0, 10)}|${a.sport}`;
    const arr = activitiesByDateSport.get(key) ?? [];
    arr.push(a);
    activitiesByDateSport.set(key, arr);
  }
  const used = new Set<string>();

  const weeks: PlanWeek[] = plan.weeks.map((week) => ({
    ...week,
    workouts: week.workouts.map((w) => {
      if (w.type === "rest") return w;
      const key = `${w.date}|${w.sport}`;
      const candidates = (activitiesByDateSport.get(key) ?? []).filter((a) => !used.has(a.id));
      if (candidates.length > 0) {
        used.add(candidates[0].id);
        return { ...w, status: "completed" as const, completedActivityId: candidates[0].id };
      }
      if (w.date < today && w.status === "planned") {
        return { ...w, status: "missed" as const };
      }
      return w;
    }),
  }));

  return { ...plan, weeks };
}

export interface AdaptationResult {
  plan: TrainingPlan;
  events: AdaptationEvent[];
}

export function adaptPlan(
  plan: TrainingPlan,
  athlete: AthleteProfile,
  activities: Activity[],
  today: string
): AdaptationResult {
  const matched = matchActivitiesToPlan(plan, activities, today);

  const dailyLoad = dailyLoadSeries(activities, athlete);
  const pmcStart = earliestActivityDate(activities) ?? matched.startDate;
  const pmc = buildPmcSeries(dailyLoad, pmcStart, addDays(today, 0));
  const latest = pmc[pmc.length - 1];

  const events: AdaptationEvent[] = [];
  let factor = 1;

  const highRisk = latest?.acwr !== undefined && latest.acwr > LOAD_MODEL_CONSTANTS.ACWR_HIGH_RISK;
  const overreached = latest !== undefined && latest.tsb < OVERREACHED_TSB_THRESHOLD;

  // Most recently *fully completed* week (its Sunday is before today).
  const lastCompletedWeek = [...matched.weeks].reverse().find((w) => addDays(w.weekStart, 6) < today);
  let missed = false;
  let aheadOfPlan = false;
  if (lastCompletedWeek) {
    const weekActual = sumLoadInRange(dailyLoad, lastCompletedWeek.weekStart, addDays(lastCompletedWeek.weekStart, 6));
    if (lastCompletedWeek.plannedLoad > 0) {
      const ratio = weekActual / lastCompletedWeek.plannedLoad;
      missed = ratio < MISSED_WEEK_THRESHOLD;
      aheadOfPlan = ratio > AHEAD_OF_PLAN_THRESHOLD;
    }
  }

  if (highRisk) {
    factor *= 0.85;
    events.push({
      id: nextEventId(),
      athleteId: athlete.id,
      planId: plan.id,
      date: today,
      reason: "high_injury_risk_acwr",
      description: `Acute:chronic workload ratio is ${latest?.acwr?.toFixed(2)}, above the ${LOAD_MODEL_CONSTANTS.ACWR_HIGH_RISK} high-injury-risk threshold.`,
      action: "Reduced upcoming weeks' target load by 15% to bring load back into a safer range.",
    });
  }
  if (overreached) {
    factor *= 0.85;
    events.push({
      id: nextEventId(),
      athleteId: athlete.id,
      planId: plan.id,
      date: today,
      reason: "overreached_low_tsb",
      description: `Training Stress Balance is ${latest?.tsb.toFixed(1)}, indicating significant accumulated fatigue.`,
      action: "Reduced upcoming weeks' target load by 15% to allow recovery before building again.",
    });
  }
  if (missed) {
    factor *= 0.85;
    events.push({
      id: nextEventId(),
      athleteId: athlete.id,
      planId: plan.id,
      date: today,
      reason: "missed_sessions",
      description: "Completed training load was under 60% of what was prescribed last week.",
      action: "Scaled back the next ramp instead of compounding a missed block on top of a higher target.",
    });
  }
  if (!highRisk && !overreached && !missed && aheadOfPlan) {
    factor *= 1.05;
    events.push({
      id: nextEventId(),
      athleteId: athlete.id,
      planId: plan.id,
      date: today,
      reason: "ahead_of_plan",
      description: "Completed training load exceeded 115% of last week's target while form and workload risk stayed healthy.",
      action: "Allowed a slightly steeper ramp for upcoming weeks.",
    });
  }

  if (factor === 1) {
    return { plan: matched, events };
  }

  const weeks: PlanWeek[] = matched.weeks.map((week) => {
    const notYetStarted = week.weekStart > today;
    if (!notYetStarted || week.phase === "race") return week;

    const adjustedTarget = Math.round(week.plannedLoad * factor);
    const workouts = buildWeekWorkouts(plan.id, week.weekStart, week.phase, adjustedTarget, athlete);
    const plannedLoad = workouts.reduce((sum, w) => sum + w.targetLoad, 0);
    return { ...week, plannedLoad, workouts };
  });

  return {
    plan: { ...matched, weeks, version: matched.version + 1 },
    events,
  };
}

function sumLoadInRange(dailyLoad: Map<string, number>, start: string, end: string): number {
  let sum = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) {
    sum += dailyLoad.get(d) ?? 0;
  }
  return sum;
}
