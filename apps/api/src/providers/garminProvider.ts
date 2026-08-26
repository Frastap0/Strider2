/**
 * Garmin Connect integration (stub).
 *
 * Real integration notes (for whoever wires this up with live credentials):
 *  - Garmin's Health API (https://developer.garmin.com/health-api) is the
 *    intended integration point for third-party apps — request access via
 *    Garmin's Developer Program (not the consumer Garmin Connect login).
 *  - Auth is OAuth 1.0a three-legged (consumer key/secret -> request token ->
 *    user authorizes -> access token/secret), unlike Fitbit/Google's OAuth2.
 *  - Garmin's model is push-based: after registering "activity" and "summary"
 *    webhooks, Garmin POSTs new activity summaries to your callback URL as
 *    they're recorded, rather than you polling a "list activities" endpoint.
 *    A production implementation would expose a webhook receiver, persist
 *    incoming payloads, and translate them to `Activity` here; polling
 *    fetchActivities() as-is is only a reasonable shim for backfill.
 *  - Required env vars: GARMIN_CONSUMER_KEY, GARMIN_CONSUMER_SECRET.
 */

import type { Activity, ProviderAdapter } from "@strider2/shared";

export class GarminProvider implements ProviderAdapter {
  readonly source = "garmin" as const;

  isConfigured(): boolean {
    return Boolean(process.env.GARMIN_CONSUMER_KEY && process.env.GARMIN_CONSUMER_SECRET);
  }

  async fetchActivities(_athleteId: string, _since?: string): Promise<Activity[]> {
    if (!this.isConfigured()) {
      throw new Error(
        "Garmin provider is not configured. Set GARMIN_CONSUMER_KEY / GARMIN_CONSUMER_SECRET " +
          "and implement the OAuth1.0a handshake + Health API webhook receiver described in " +
          "src/providers/garminProvider.ts before connecting real accounts."
      );
    }
    throw new Error("Garmin live sync is not yet implemented — see file header for the integration plan.");
  }
}
