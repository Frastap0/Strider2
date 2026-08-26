import { Router } from "express";
import { db, persist } from "../db.js";
import { getProvider } from "../providers/registry.js";
import { adaptPlan } from "../training/adaptationEngine.js";

const router: Router = Router();

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Pull the latest activities from every connected provider, store new ones,
 * and re-run the adaptation engine against the athlete's active plan (if
 * any) so the plan reacts to what actually happened.
 */
router.post("/:athleteId", async (req, res) => {
  const athlete = db.athletes[req.params.athleteId];
  if (!athlete) return res.status(404).json({ error: "Athlete not found" });

  const accounts = Object.values(db.providerAccounts).filter(
    (a) => a.athleteId === athlete.id && a.status === "connected"
  );
  if (accounts.length === 0) {
    return res.status(400).json({ error: "No connected providers. Connect at least one (e.g. mock) before syncing." });
  }

  const existingKeys = new Set(
    Object.values(db.activities)
      .filter((a) => a.athleteId === athlete.id)
      .map((a) => `${a.source}|${a.externalId}`)
  );

  let newCount = 0;
  const errors: { provider: string; message: string }[] = [];

  for (const account of accounts) {
    try {
      const adapter = getProvider(account.provider);
      const fetched = await adapter.fetchActivities(athlete.id);
      for (const activity of fetched) {
        const key = `${activity.source}|${activity.externalId}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        db.activities[activity.id] = activity;
        newCount += 1;
      }
    } catch (err) {
      errors.push({ provider: account.provider, message: (err as Error).message });
    }
  }

  const activities = Object.values(db.activities).filter((a) => a.athleteId === athlete.id);

  const plan = Object.values(db.plans)
    .filter((p) => p.athleteId === athlete.id)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];

  let events: ReturnType<typeof adaptPlan>["events"] = [];
  if (plan) {
    const result = adaptPlan(plan, athlete, activities, todayIso());
    db.plans[plan.id] = result.plan;
    for (const e of result.events) db.adaptationEvents[e.id] = e;
    events = result.events;
  }

  persist();
  res.json({ newActivities: newCount, providerErrors: errors, adaptationEvents: events, plan: plan ? db.plans[plan.id] : null });
});

export default router;
