/**
 * Periodized, multi-sport plan generation.
 *
 * Periodization structure (base -> build -> peak -> taper -> race) follows
 * classic linear periodization (Bompa & Haff, "Periodization: Theory and
 * Methodology of Training"). Within each week, session intensity follows the
 * polarized ~80/20 easy:hard distribution associated with elite endurance
 * athletes (Seiler, 2010, "What is best practice for training intensity and
 * duration distribution in endurance athletes?"). Volume ramps by ~5-8% a
 * week with a cutback ("recovery") week every 4th week, the step-loading
 * pattern widely used to manage overload while limiting injury/overtraining
 * risk. The taper cuts volume 40-60% while preserving some intensity, per
 * Mujika & Padilla, 2003, "Scientific bases for precompetition tapering
 * strategies".
 *
 * This is an explicitly heuristic v1: it encodes well-established rules of
 * thumb, not an individualized physiological model. See docs/RESEARCH_NOTES.md
 * for the full citation list and ideas for a more personalized v2 (e.g.
 * sport-specific power/pace-zone TSS, HRV-informed readiness).
 */

import type {
  AthleteProfile,
  Goal,
  PlanWeek,
  Sport,
  TrainingPhase,
  TrainingPlan,
  Workout,
  WorkoutType,
} from "@strider2/shared";

interface WorkoutTemplate {
  rpe: number;
  baseDurationMin: number;
}

export const WORKOUT_TEMPLATES: Record<WorkoutType, WorkoutTemplate> = {
  rest: { rpe: 0, baseDurationMin: 0 },
  recovery: { rpe: 2, baseDurationMin: 30 },
  easy: { rpe: 3, baseDurationMin: 45 },
  tempo: { rpe: 6, baseDurationMin: 40 },
  threshold: { rpe: 7, baseDurationMin: 35 },
  interval: { rpe: 8, baseDurationMin: 35 },
  long: { rpe: 4, baseDurationMin: 75 },
  strength: { rpe: 5, baseDurationMin: 45 },
  race: { rpe: 9, baseDurationMin: 90 },
};

const WORKOUT_TITLES: Record<WorkoutType, string> = {
  rest: "Rest day",
  recovery: "Active recovery",
  easy: "Easy aerobic",
  tempo: "Tempo",
  threshold: "Threshold intervals",
  interval: "VO2 intervals",
  long: "Long session",
  strength: "Strength & conditioning",
  race: "Race day",
};

const WORKOUT_DESCRIPTIONS: Record<WorkoutType, string> = {
  rest: "Full rest. No structured training.",
  recovery: "Very easy effort, conversational, purely to promote blood flow and recovery.",
  easy: "Aerobic, conversational pace. Should feel comfortably sustainable.",
  tempo: "Comfortably hard, sustained effort at roughly 'marathon-to-half-marathon' intensity.",
  threshold: "Sustained effort at lactate threshold, broken into repeats with short recoveries.",
  interval: "Short, high-intensity repeats near VO2max with full recoveries between.",
  long: "Extended aerobic session to build endurance and durability.",
  strength: "General strength and mobility work to support injury resilience.",
  race: "Goal event — race day.",
};

/** Weekly Mon->Sun template per macro phase. */
const PHASE_TEMPLATES: Record<Exclude<TrainingPhase, "race">, WorkoutType[]> = {
  base: ["rest", "easy", "strength", "easy", "easy", "long", "easy"],
  build: ["rest", "tempo", "strength", "easy", "easy", "long", "interval"],
  peak: ["rest", "threshold", "strength", "easy", "interval", "long", "easy"],
  recovery: ["rest", "recovery", "easy", "rest", "recovery", "easy", "rest"],
  taper: ["rest", "tempo", "easy", "rest", "easy", "easy", "rest"],
};

/** Order in which slots get downgraded to rest when the athlete has fewer available days. */
const TRIM_PRIORITY: WorkoutType[] = ["easy", "strength", "recovery", "tempo", "threshold", "long", "interval"];

function mondayOnOrBefore(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  const dow = d.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  d.setUTCDate(d.getUTCDate() + diffToMonday);
  return d.toISOString().slice(0, 10);
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function dayIndex(dateStr: string): number {
  // Mon=0..Sun=6
  const dow = new Date(dateStr + "T00:00:00Z").getUTCDay();
  return dow === 0 ? 6 : dow - 1;
}

function diffWeeks(fromMonday: string, toMonday: string): number {
  const a = new Date(fromMonday + "T00:00:00Z").getTime();
  const b = new Date(toMonday + "T00:00:00Z").getTime();
  return Math.round((b - a) / (7 * 24 * 60 * 60 * 1000));
}

/**
 * Assign a macro phase to each week between the plan start and the goal
 * event, with a cutback ("recovery") week inserted every 4th week.
 */
export function assignPhases(totalWeeks: number, priority: Goal["priority"]): TrainingPhase[] {
  if (totalWeeks <= 1) return ["race"];

  const taperWeeks = totalWeeks >= 4 ? (priority === "A" ? 2 : priority === "B" ? 1 : 1) : 0;
  const peakWeeks = totalWeeks >= 8 ? (priority === "A" ? 2 : 1) : totalWeeks >= 5 ? 1 : 0;
  let remaining = totalWeeks - 1 /* race week */ - taperWeeks - peakWeeks;
  if (remaining < 0) remaining = 0;

  const buildWeeks = Math.floor(remaining / 2);
  const baseWeeks = remaining - buildWeeks;

  const sequence: TrainingPhase[] = [
    ...Array(baseWeeks).fill("base" as TrainingPhase),
    ...Array(buildWeeks).fill("build" as TrainingPhase),
    ...Array(peakWeeks).fill("peak" as TrainingPhase),
    ...Array(taperWeeks).fill("taper" as TrainingPhase),
    "race",
  ];

  // Pad/truncate defensively in case of rounding.
  while (sequence.length < totalWeeks) sequence.unshift("base");
  while (sequence.length > totalWeeks) {
    const cut = sequence.findIndex((p) => p === "base");
    sequence.splice(cut >= 0 ? cut : 0, 1);
  }

  // Cutback week every 4th week (never overriding taper/race).
  for (let i = 0; i < sequence.length; i++) {
    if ((i + 1) % 4 === 0 && sequence[i] !== "taper" && sequence[i] !== "race") {
      sequence[i] = "recovery";
    }
  }

  return sequence;
}

/** Estimate a sensible starting weekly load from recent history, or a default for a new athlete. */
export function estimateBaselineWeeklyLoad(
  recentDailyLoad: Map<string, number> | undefined,
  athlete: AthleteProfile
): number {
  if (recentDailyLoad && recentDailyLoad.size > 0) {
    const values = [...recentDailyLoad.values()];
    const sum = values.reduce((a, b) => a + b, 0);
    // Treat the supplied history as ~2 weeks of context.
    const weeks = Math.max(values.length / 7, 1);
    const weeklyAvg = sum / weeks;
    if (weeklyAvg > 0) return Math.round(weeklyAvg);
  }
  // No history: assume the athlete trains their available hours at a
  // mostly-easy average RPE (~3.5), consistent with a polarized base week.
  return Math.round(athlete.availableHoursPerWeek * 60 * 3.5);
}

/** Compute each week's target load given the phase sequence and a starting baseline. */
export function computeWeeklyTargets(
  phases: TrainingPhase[],
  baselineWeeklyLoad: number,
  rampRate = 1.07
): number[] {
  const targets: number[] = [];
  let rampLevel = baselineWeeklyLoad;
  let lastNonCutback = baselineWeeklyLoad;

  for (const phase of phases) {
    if (phase === "race") {
      targets.push(Math.round(lastNonCutback * 0.25));
    } else if (phase === "taper") {
      // First taper week ~65% of peak, subsequent taper weeks step down further
      // (Mujika & Padilla: 40-60% volume reduction).
      const taperStepsSoFar = targets.length > 0 && phases[targets.length - 1] === "taper" ? 1 : 0;
      const factor = taperStepsSoFar === 0 ? 0.65 : 0.5;
      targets.push(Math.round(lastNonCutback * factor));
    } else if (phase === "recovery") {
      targets.push(Math.round(rampLevel * 0.7));
      // Cutback weeks don't reset the ramp — the next build week continues from rampLevel.
    } else {
      rampLevel = phase === "peak" ? rampLevel : rampLevel * rampRate;
      targets.push(Math.round(rampLevel));
      lastNonCutback = rampLevel;
    }
  }
  return targets;
}

function trimToAvailableDays(template: WorkoutType[], availableDaysPerWeek: number): WorkoutType[] {
  const result = [...template];
  const activeCount = () => result.filter((t) => t !== "rest").length;
  for (const trimType of TRIM_PRIORITY) {
    while (activeCount() > availableDaysPerWeek) {
      const idx = result.indexOf(trimType);
      if (idx === -1) break;
      result[idx] = "rest";
    }
    if (activeCount() <= availableDaysPerWeek) break;
  }
  return result;
}

let workoutCounter = 0;
function nextId(prefix: string): string {
  workoutCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${workoutCounter}`;
}

function makeWorkout(
  planId: string,
  date: string,
  sport: Sport,
  type: WorkoutType,
  durationMin: number
): Workout {
  const template = WORKOUT_TEMPLATES[type];
  return {
    id: nextId("wk"),
    planId,
    date,
    sport,
    type,
    title: WORKOUT_TITLES[type],
    description: WORKOUT_DESCRIPTIONS[type],
    targetDurationMin: Math.round(durationMin),
    targetLoad: Math.round(durationMin * template.rpe),
    status: "planned",
  };
}

/**
 * Build one week of workouts for a non-race phase, scaling the template's
 * durations so the week's total load lands close to `targetLoad`.
 */
export function buildWeekWorkouts(
  planId: string,
  weekStart: string,
  phase: Exclude<TrainingPhase, "race">,
  targetLoad: number,
  athlete: AthleteProfile
): Workout[] {
  const rawTemplate = PHASE_TEMPLATES[phase];
  const template = trimToAvailableDays(rawTemplate, Math.max(athlete.availableDaysPerWeek, 3));

  const enduranceSports = athlete.sports.filter((s) => s !== "strength");
  const rotation = enduranceSports.length > 0 ? enduranceSports : (["running"] as Sport[]);
  let rotationIdx = 0;

  // Resolve each slot to a concrete (sport, type), falling back from
  // 'strength' to an easy endurance session if the athlete doesn't lift.
  const resolved = template.map((type) => {
    if (type === "strength" && !athlete.sports.includes("strength")) {
      return "easy" as WorkoutType;
    }
    return type;
  });

  const templateLoadSum = resolved.reduce((sum, type) => {
    const t = WORKOUT_TEMPLATES[type];
    return sum + t.baseDurationMin * t.rpe;
  }, 0);
  const scale = templateLoadSum > 0 ? targetLoad / templateLoadSum : 0;

  const workouts: Workout[] = [];
  resolved.forEach((type, i) => {
    const date = addDays(weekStart, i);
    if (type === "rest") {
      workouts.push(makeWorkout(planId, date, rotation[0], "rest", 0));
      return;
    }
    const sport: Sport = type === "strength" ? "strength" : rotation[rotationIdx++ % rotation.length];
    const template2 = WORKOUT_TEMPLATES[type];
    const scaledDuration = Math.max(15, template2.baseDurationMin * scale);
    workouts.push(makeWorkout(planId, date, sport, type, scaledDuration));
  });

  return workouts;
}

/** Build the race week: taper continuation + race day placed on the exact event date. */
export function buildRaceWeek(planId: string, weekStart: string, goal: Goal, athlete: AthleteProfile): Workout[] {
  const raceOffset = dayIndex(goal.eventDate);
  const days: WorkoutType[] = Array(7).fill("rest");
  if (raceOffset - 2 >= 0) days[raceOffset - 2] = "easy";
  if (raceOffset - 1 >= 0) days[raceOffset - 1] = "rest";
  days[raceOffset] = "race";
  if (raceOffset + 1 <= 6) days[raceOffset + 1] = "recovery";

  const enduranceSports = athlete.sports.filter((s) => s !== "strength");
  const primary = enduranceSports[0] ?? "running";

  return days.map((type, i) => {
    const date = addDays(weekStart, i);
    const sport: Sport = type === "race" ? goal.sport : primary;
    const template = WORKOUT_TEMPLATES[type];
    return makeWorkout(planId, date, sport, type, template.baseDurationMin);
  });
}

export interface GeneratePlanInput {
  athlete: AthleteProfile;
  goal: Goal;
  startDate: string;
  /** Optional recent daily-load history (e.g. last 14 days) to calibrate the starting point. */
  recentDailyLoad?: Map<string, number>;
}

export function generatePlan(input: GeneratePlanInput): TrainingPlan {
  const { athlete, goal, startDate, recentDailyLoad } = input;
  const planId = nextId("plan");

  const weekStart = mondayOnOrBefore(startDate);
  const eventWeekStart = mondayOnOrBefore(goal.eventDate);
  const totalWeeks = Math.max(diffWeeks(weekStart, eventWeekStart) + 1, 1);

  const phases = assignPhases(totalWeeks, goal.priority);
  const baseline = estimateBaselineWeeklyLoad(recentDailyLoad, athlete);
  const targets = computeWeeklyTargets(phases, baseline);

  const weeks: PlanWeek[] = phases.map((phase, i) => {
    const thisWeekStart = addDays(weekStart, i * 7);
    const workouts =
      phase === "race"
        ? buildRaceWeek(planId, thisWeekStart, goal, athlete)
        : buildWeekWorkouts(planId, thisWeekStart, phase, targets[i], athlete);
    const plannedLoad = workouts.reduce((sum, w) => sum + w.targetLoad, 0);
    return { weekStart: thisWeekStart, phase, plannedLoad, workouts };
  });

  return {
    id: planId,
    athleteId: athlete.id,
    goalId: goal.id,
    createdAt: new Date().toISOString(),
    startDate: weekStart,
    endDate: addDays(weekStart, totalWeeks * 7 - 1),
    weeks,
    version: 1,
  };
}
