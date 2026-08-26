/**
 * Google Fit integration (stub).
 *
 * Real integration notes:
 *  - Standard OAuth2 against Google's identity platform. Scope:
 *    `https://www.googleapis.com/auth/fitness.activity.read`.
 *  - Sessions/activities: GET https://www.googleapis.com/fitness/v1/users/me/sessions
 *    (https://developers.google.com/fit/rest/v1/reference/users/sessions/list),
 *    then pull per-session datasets (heart rate, distance, calories) via the
 *    aggregate endpoint for each session's time range.
 *  - Heads-up: Google is deprecating the Fit REST API in favor of Health
 *    Connect on-device (Android) — a production build should plan a migration
 *    path rather than treating the Fit API as long-term stable.
 *  - Required env vars: GOOGLE_FIT_CLIENT_ID, GOOGLE_FIT_CLIENT_SECRET.
 */

import type { Activity, ProviderAdapter } from "@strider2/shared";

export class GoogleFitProvider implements ProviderAdapter {
  readonly source = "google_fit" as const;

  isConfigured(): boolean {
    return Boolean(process.env.GOOGLE_FIT_CLIENT_ID && process.env.GOOGLE_FIT_CLIENT_SECRET);
  }

  async fetchActivities(_athleteId: string, _since?: string): Promise<Activity[]> {
    if (!this.isConfigured()) {
      throw new Error(
        "Google Fit provider is not configured. Set GOOGLE_FIT_CLIENT_ID / GOOGLE_FIT_CLIENT_SECRET " +
          "and implement the OAuth2 flow described in src/providers/googleFitProvider.ts before " +
          "connecting real accounts."
      );
    }
    throw new Error("Google Fit live sync is not yet implemented — see file header for the integration plan.");
  }
}
