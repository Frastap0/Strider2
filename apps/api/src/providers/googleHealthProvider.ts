/**
 * Google Health API integration — covers Fitbit devices, Pixel Watches, and
 * anything else feeding Google's unified health platform (see
 * packages/shared/src/types.ts for why this replaced separate `fitbit` /
 * `google_fit` sources).
 *
 * The OAuth2 handshake (src/oauth/googleHealth.ts, src/oauth/tokenStore.ts,
 * src/routes/oauth.ts) is standard Google OAuth2 and should work as-is once
 * you've set up a Google Cloud project (see README.md).
 *
 * The data-fetch below is the newer, less-documented part: Google's public
 * docs for this API are thin on worked examples as of writing, so treat the
 * field-mapping in `mapDataPointToActivity` as a best-effort first pass, not
 * gospel. Set DEBUG_GOOGLE_HEALTH=1 and run a sync — the raw shape of the
 * first data point gets logged so the mapping can be corrected against a
 * real response rather than guesswork.
 *
 * Endpoint (confirmed via Google's REST reference index):
 *   GET https://health.googleapis.com/v4/users/me/dataTypes/{dataType}/dataPoints
 * returning { dataPoints: [...], nextPageToken?, _hints? }.
 */

import type { Activity, ProviderAdapter, Sport } from "@strider2/shared";
import { db } from "../db.js";
import { getGoogleHealthConfig } from "../oauth/googleHealth.js";
import { getValidGoogleHealthAccessToken } from "../oauth/tokenStore.js";

const API_BASE = "https://health.googleapis.com/v4";
/** Session-type data type covering workouts/exercise. */
const EXERCISE_DATA_TYPE = "exercise";

const EXERCISE_TYPE_TO_SPORT: Record<string, Sport> = {
  running: "running",
  run: "running",
  jogging: "running",
  treadmill_running: "running",
  biking: "cycling",
  cycling: "cycling",
  road_biking: "cycling",
  spinning: "cycling",
  swimming: "swimming",
  pool_swimming: "swimming",
  open_water_swimming: "swimming",
  strength_training: "strength",
  weightlifting: "strength",
  crossfit: "strength",
};

function mapExerciseTypeToSport(raw: unknown): Sport {
  if (typeof raw !== "string") return "other";
  return EXERCISE_TYPE_TO_SPORT[raw.toLowerCase()] ?? "other";
}

function parseTimeMs(value: unknown): number | undefined {
  if (typeof value === "string") {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? undefined : ms;
  }
  if (typeof value === "number") {
    // Handle both epoch-seconds and epoch-millis defensively.
    return value > 1e12 ? value : value * 1000;
  }
  return undefined;
}

/**
 * Best-effort mapping from a raw Google Health API data point to our
 * `Activity` shape. Reads several plausible field locations defensively so
 * a partially-wrong guess about the exact schema doesn't throw — worst case
 * a field comes back undefined and gets estimated elsewhere (see
 * training/load.ts's HR-based RPE fallback).
 */
function mapDataPointToActivity(athleteId: string, dp: Record<string, any>): Activity | null {
  const startTime = parseTimeMs(dp.startTime ?? dp.interval?.startTime ?? dp.start_time);
  const endTime = parseTimeMs(dp.endTime ?? dp.interval?.endTime ?? dp.end_time);
  if (startTime === undefined) return null;

  const durationSec =
    endTime !== undefined ? Math.max(0, Math.round((endTime - startTime) / 1000)) : Math.round((dp.durationSeconds ?? 0) as number);

  const exerciseTypeRaw = dp.exerciseType ?? dp.value?.exerciseType ?? dp.metadata?.exerciseType ?? dp.activityType;
  const externalId = String(dp.dataPointId ?? dp.id ?? dp.name ?? `${startTime}-${endTime ?? ""}`);

  return {
    id: `google_health_${athleteId}_${externalId}`,
    athleteId,
    source: "google_health",
    externalId,
    sport: mapExerciseTypeToSport(exerciseTypeRaw),
    startTime: new Date(startTime).toISOString(),
    durationSec,
    distanceMeters: dp.distanceMeters ?? dp.distance?.meters ?? undefined,
    avgHeartRate: dp.averageHeartRate ?? dp.heartRate?.average ?? undefined,
    maxHeartRate: dp.maxHeartRate ?? dp.heartRate?.max ?? undefined,
    calories: dp.calories ?? dp.energy?.calories ?? undefined,
    elevationGainMeters: dp.elevationGainMeters ?? undefined,
  };
}

export class GoogleHealthProvider implements ProviderAdapter {
  readonly source = "google_health" as const;

  isConfigured(): boolean {
    return getGoogleHealthConfig() !== null;
  }

  async fetchActivities(athleteId: string, since?: string): Promise<Activity[]> {
    if (!this.isConfigured()) {
      throw new Error("Google Health provider is not configured — set GOOGLE_HEALTH_CLIENT_ID / GOOGLE_HEALTH_CLIENT_SECRET.");
    }

    const account = Object.values(db.providerAccounts).find(
      (a) => a.athleteId === athleteId && a.provider === "google_health" && a.status === "connected"
    );
    if (!account) {
      throw new Error("No connected Google Health account for this athlete — connect it first.");
    }

    const accessToken = await getValidGoogleHealthAccessToken(account.id);

    const activities: Activity[] = [];
    let pageToken: string | undefined;
    const debug = process.env.DEBUG_GOOGLE_HEALTH === "1";
    let loggedSample = false;

    do {
      const url = new URL(`${API_BASE}/users/me/dataTypes/${EXERCISE_DATA_TYPE}/dataPoints`);
      if (pageToken) url.searchParams.set("pageToken", pageToken);

      const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`Google Health API returned ${res.status} for ${url.pathname}: ${text}`);
      }
      const body = (await res.json()) as { dataPoints?: Record<string, any>[]; nextPageToken?: string };

      if (debug && !loggedSample && body.dataPoints?.length) {
        console.warn("[google_health] sample dataPoint (DEBUG_GOOGLE_HEALTH=1):", JSON.stringify(body.dataPoints[0], null, 2));
        loggedSample = true;
      }

      for (const dp of body.dataPoints ?? []) {
        const activity = mapDataPointToActivity(athleteId, dp);
        if (activity) activities.push(activity);
      }
      pageToken = body.nextPageToken;
    } while (pageToken);

    return since ? activities.filter((a) => a.startTime >= since) : activities;
  }
}
