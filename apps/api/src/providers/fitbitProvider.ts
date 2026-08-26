/**
 * Fitbit integration (stub).
 *
 * Real integration notes:
 *  - Standard OAuth2 Authorization Code flow against api.fitbit.com
 *    (https://dev.fitbit.com/build/reference/web-api/authorization/).
 *    Scopes needed: `activity`, `heartrate`, `profile`.
 *  - List activities: GET /1/user/-/activities/list.json?afterDate=...&sort=asc
 *    (https://dev.fitbit.com/build/reference/web-api/activity/get-activity-list/).
 *  - Access tokens expire (~8h); store the refresh token per athlete and
 *    refresh via POST /oauth2/token before each sync.
 *  - Required env vars: FITBIT_CLIENT_ID, FITBIT_CLIENT_SECRET.
 */

import type { Activity, ProviderAdapter } from "@strider2/shared";

export class FitbitProvider implements ProviderAdapter {
  readonly source = "fitbit" as const;

  isConfigured(): boolean {
    return Boolean(process.env.FITBIT_CLIENT_ID && process.env.FITBIT_CLIENT_SECRET);
  }

  async fetchActivities(_athleteId: string, _since?: string): Promise<Activity[]> {
    if (!this.isConfigured()) {
      throw new Error(
        "Fitbit provider is not configured. Set FITBIT_CLIENT_ID / FITBIT_CLIENT_SECRET and " +
          "implement the OAuth2 authorization-code flow described in src/providers/fitbitProvider.ts " +
          "before connecting real accounts."
      );
    }
    throw new Error("Fitbit live sync is not yet implemented — see file header for the integration plan.");
  }
}
