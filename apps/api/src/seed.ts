/**
 * Seeds a demo athlete with ~90 days of mock multi-sport history, a goal
 * race, and a generated plan — so `pnpm dev:api` + `pnpm dev:web` has
 * something to look at immediately. Run with `pnpm seed`.
 */
import { db, persist, resetDb } from "./db.js";
import type { AthleteProfile, Goal, ProviderAccount } from "@strider2/shared";
import { MockProvider } from "./providers/mockProvider.js";
import { generatePlan } from "./training/planGenerator.js";
import { dailyLoadSeries } from "./training/load.js";

async function main() {
  resetDb();

  const athlete: AthleteProfile = {
    id: "athlete_demo",
    name: "Martin Hurst",
    email: "martin.hurst@gmail.com",
    sports: ["running", "cycling", "swimming", "strength"],
    maxHeartRate: 188,
    restingHeartRate: 52,
    thresholdHeartRate: 168,
    availableDaysPerWeek: 6,
    availableHoursPerWeek: 8,
  };
  db.athletes[athlete.id] = athlete;

  const account: ProviderAccount = {
    id: "pa_demo_mock",
    athleteId: athlete.id,
    provider: "mock",
    connectedAt: new Date().toISOString(),
    status: "connected",
  };
  db.providerAccounts[account.id] = account;

  const provider = new MockProvider();
  const activities = await provider.fetchActivities(athlete.id);
  for (const activity of activities) db.activities[activity.id] = activity;

  const eventDate = new Date();
  eventDate.setUTCDate(eventDate.getUTCDate() + 16 * 7);

  const goal: Goal = {
    id: "goal_demo_marathon",
    athleteId: athlete.id,
    sport: "running",
    eventName: "Demo City Marathon",
    eventDate: eventDate.toISOString().slice(0, 10),
    priority: "A",
    targetDescription: "Sub-3:45 marathon",
  };
  db.goals[goal.id] = goal;

  const recentDailyLoad = dailyLoadSeries(activities, athlete);
  const plan = generatePlan({
    athlete,
    goal,
    startDate: new Date().toISOString().slice(0, 10),
    recentDailyLoad,
  });
  db.plans[plan.id] = plan;

  persist();

  console.log(`Seeded athlete ${athlete.id} with ${activities.length} activities and a ${plan.weeks.length}-week plan toward "${goal.eventName}".`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
