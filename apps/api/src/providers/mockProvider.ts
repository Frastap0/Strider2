/**
 * MockProvider generates a realistic multi-sport activity history so the
 * whole system (load model, PMC chart, plan generation, adaptation) can be
 * exercised end-to-end without live Garmin/Fitbit/Google Fit credentials.
 *
 * It's deterministic per athleteId (seeded PRNG) so re-syncing the same
 * mock athlete doesn't produce a different history every time.
 */

import type { Activity, ProviderAdapter, Sport } from "@strider2/shared";

function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFromString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  }
  return h;
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00.000Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

export class MockProvider implements ProviderAdapter {
  readonly source = "mock" as const;

  isConfigured(): boolean {
    return true;
  }

  async fetchActivities(athleteId: string, since?: string): Promise<Activity[]> {
    const rand = mulberry32(seedFromString(athleteId));
    const days = 90;
    const today = new Date();
    const startDate = new Date(today);
    startDate.setUTCDate(startDate.getUTCDate() - days);

    const sports: Sport[] = ["running", "cycling", "swimming", "strength"];
    const activities: Activity[] = [];
    let idCounter = 0;

    for (let i = 0; i < days; i++) {
      const date = addDays(startDate.toISOString().slice(0, 10), i);
      const dow = new Date(date).getUTCDay(); // 0 Sun .. 6 Sat
      const isWeekend = dow === 0 || dow === 6;

      // Roughly 5-6 training days/week: skip ~1-2 days a week at random.
      const skip = rand() < (isWeekend ? 0.1 : 0.22);
      if (skip) continue;

      const sport = sports[Math.floor(rand() * sports.length)];
      let durationMin: number;
      let avgHr: number;
      let rpe: number | undefined;
      let distanceMeters: number | undefined;

      switch (sport) {
        case "running":
          durationMin = isWeekend ? 60 + rand() * 60 : 30 + rand() * 30;
          avgHr = 135 + rand() * 25;
          distanceMeters = Math.round(durationMin * (150 + rand() * 40));
          break;
        case "cycling":
          durationMin = isWeekend ? 90 + rand() * 60 : 40 + rand() * 30;
          avgHr = 125 + rand() * 25;
          distanceMeters = Math.round(durationMin * (400 + rand() * 150));
          break;
        case "swimming":
          durationMin = 30 + rand() * 30;
          avgHr = 120 + rand() * 20;
          distanceMeters = Math.round(durationMin * (40 + rand() * 15));
          break;
        case "strength":
        default:
          durationMin = 30 + rand() * 25;
          avgHr = 105 + rand() * 20;
          break;
      }

      // Occasionally the "watch" doesn't have an RPE rating (auto-detected activity).
      if (rand() > 0.35) {
        rpe = Math.max(1, Math.min(10, Math.round(3 + rand() * 5)));
      }

      idCounter += 1;
      activities.push({
        id: `mock_${athleteId}_${idCounter}`,
        athleteId,
        source: "mock",
        externalId: `mock-ext-${athleteId}-${i}`,
        sport,
        startTime: new Date(date).toISOString(),
        durationSec: Math.round(durationMin * 60),
        distanceMeters,
        avgHeartRate: Math.round(avgHr),
        maxHeartRate: Math.round(avgHr + 10 + rand() * 15),
        calories: Math.round(durationMin * 9),
        rpe,
      });
    }

    if (since) {
      return activities.filter((a) => a.startTime >= since);
    }
    return activities;
  }
}
