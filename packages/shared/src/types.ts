/**
 * Shared domain types for Strider2 — the multi-sport AI training coach.
 *
 * These types are the contract between the ingestion layer (Garmin / Google
 * Health / manual entry), the training-science engine (load, periodized plan
 * generation, adaptation) and the API/web layers.
 */

export type Sport = "running" | "cycling" | "swimming" | "strength" | "other";

/**
 * `google_health` covers Fitbit devices, Pixel Watches, and any other source
 * feeding Google's unified Google Health API — Google folded both the old
 * Google Fit REST API and the legacy Fitbit Web API into this one API (new
 * developer sign-ups for Google Fit closed May 2024; legacy Fitbit Web API
 * sunsets September 2026), so there's a single `ProviderAdapter` for all of
 * it rather than separate `fitbit` / `google_fit` sources.
 */
export type DataSource = "garmin" | "google_health" | "mock" | "manual";

/** A single completed activity, normalized from whichever provider it came from. */
export interface Activity {
  id: string;
  athleteId: string;
  source: DataSource;
  /** Provider's own id for this activity, for de-duplication on re-sync. */
  externalId: string;
  sport: Sport;
  startTime: string; // ISO 8601
  durationSec: number;
  distanceMeters?: number;
  avgHeartRate?: number;
  maxHeartRate?: number;
  elevationGainMeters?: number;
  calories?: number;
  /**
   * Rate of Perceived Exertion, 1-10 (Foster et al., 1996/2001 session-RPE method).
   * Supplied by the athlete, or estimated from HR relative to threshold when absent.
   */
  rpe?: number;
  notes?: string;
}

/** Physiological / logistical profile used to personalize load and plan generation. */
export interface AthleteProfile {
  id: string;
  name: string;
  email: string;
  sports: Sport[];
  maxHeartRate?: number;
  restingHeartRate?: number;
  thresholdHeartRate?: number;
  /** Days per week the athlete can realistically train. */
  availableDaysPerWeek: number;
  /** Target training hours per week at current capacity. */
  availableHoursPerWeek: number;
}

export type RacePriority = "A" | "B" | "C";

/** A goal event the training plan is built (and periodized) around. */
export interface Goal {
  id: string;
  athleteId: string;
  sport: Sport;
  eventName: string;
  eventDate: string; // ISO date
  priority: RacePriority;
  targetDescription?: string; // e.g. "sub-3:30 marathon", "finish Olympic-distance triathlon"
}

export type TrainingPhase =
  | "base"
  | "build"
  | "peak"
  | "taper"
  | "race"
  | "recovery";

export type WorkoutType =
  | "rest"
  | "recovery"
  | "easy"
  | "tempo"
  | "threshold"
  | "interval"
  | "long"
  | "strength"
  | "race";

export type WorkoutStatus = "planned" | "completed" | "missed" | "modified";

/** A single prescribed session within a plan. */
export interface Workout {
  id: string;
  planId: string;
  date: string; // ISO date
  sport: Sport;
  type: WorkoutType;
  title: string;
  description: string;
  targetDurationMin: number;
  /** Estimated training load (session-RPE scale) this workout should produce. */
  targetLoad: number;
  status: WorkoutStatus;
  /** Set once an activity is matched to this planned workout. */
  completedActivityId?: string;
}

/** One week of the plan, tagged with its periodization phase. */
export interface PlanWeek {
  weekStart: string; // ISO date, Monday
  phase: TrainingPhase;
  plannedLoad: number;
  workouts: Workout[];
}

export interface TrainingPlan {
  id: string;
  athleteId: string;
  goalId: string;
  createdAt: string;
  startDate: string;
  endDate: string;
  weeks: PlanWeek[];
  /** Bumped every time the adaptation engine regenerates upcoming weeks. */
  version: number;
}

/** Daily point on the Performance Manager Chart (Coggan's CTL/ATL/TSB model). */
export interface TrainingLoadPoint {
  date: string; // ISO date
  dailyLoad: number;
  ctl: number; // Chronic Training Load ("fitness"), 42-day EWMA
  atl: number; // Acute Training Load ("fatigue"), 7-day EWMA
  tsb: number; // Training Stress Balance ("form") = yesterday's CTL - yesterday's ATL
  acwr?: number; // Acute:Chronic Workload Ratio (7d sum / 28d avg-weekly), Gabbett 2016
}

export type AdaptationReason =
  | "missed_sessions"
  | "high_injury_risk_acwr"
  | "overreached_low_tsb"
  | "ahead_of_plan"
  | "illness_flag";

/** A record of the adaptation engine changing the plan, and why. */
export interface AdaptationEvent {
  id: string;
  athleteId: string;
  planId: string;
  date: string;
  reason: AdaptationReason;
  description: string;
  action: string;
}

export interface ProviderAccount {
  id: string;
  athleteId: string;
  provider: DataSource;
  connectedAt: string;
  status: "connected" | "disconnected" | "error";
}

/**
 * Contract every data-source integration implements. Real providers (Garmin,
 * Google Health) authenticate via OAuth and translate their native activity
 * format into `Activity`; `MockProvider` generates realistic synthetic
 * history so the rest of the system is fully exercised without live
 * credentials.
 */
export interface ProviderAdapter {
  readonly source: DataSource;
  /** Whether this adapter has the credentials/config needed to run for real. */
  isConfigured(): boolean;
  /** Fetch activities newer than `since` (or all history if omitted). */
  fetchActivities(athleteId: string, since?: string): Promise<Activity[]>;
}
