import { Router } from "express";
import { z } from "zod";
import { db, persist } from "../db.js";
import { generatePlan } from "../training/planGenerator.js";
import { dailyLoadSeries, buildPmcSeries, earliestActivityDate } from "../training/load.js";
import { matchActivitiesToPlan } from "../training/adaptationEngine.js";

const router: Router = Router();

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function latestPlanFor(athleteId: string) {
  return Object.values(db.plans)
    .filter((p) => p.athleteId === athleteId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
}

const generateSchema = z.object({
  goalId: z.string(),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

router.post("/:athleteId/generate", (req, res) => {
  const athlete = db.athletes[req.params.athleteId];
  if (!athlete) return res.status(404).json({ error: "Athlete not found" });

  const parsed = generateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const goal = db.goals[parsed.data.goalId];
  if (!goal || goal.athleteId !== athlete.id) return res.status(404).json({ error: "Goal not found" });

  const activities = Object.values(db.activities).filter((a) => a.athleteId === athlete.id);
  const recentDailyLoad = dailyLoadSeries(activities, athlete);

  const plan = generatePlan({
    athlete,
    goal,
    startDate: parsed.data.startDate ?? todayIso(),
    recentDailyLoad,
  });

  db.plans[plan.id] = plan;
  persist();
  res.status(201).json(plan);
});

router.get("/:athleteId", (req, res) => {
  const athlete = db.athletes[req.params.athleteId];
  if (!athlete) return res.status(404).json({ error: "Athlete not found" });

  const plan = latestPlanFor(athlete.id);
  if (!plan) return res.status(404).json({ error: "No plan generated yet" });

  const activities = Object.values(db.activities).filter((a) => a.athleteId === athlete.id);
  const matched = matchActivitiesToPlan(plan, activities, todayIso());
  res.json(matched);
});

router.get("/:athleteId/load", (req, res) => {
  const athlete = db.athletes[req.params.athleteId];
  if (!athlete) return res.status(404).json({ error: "Athlete not found" });

  const activities = Object.values(db.activities).filter((a) => a.athleteId === athlete.id);
  const dailyLoad = dailyLoadSeries(activities, athlete);

  const plan = latestPlanFor(athlete.id);
  // Default to the athlete's full activity history (not just the plan's
  // start date) so CTL/ATL reflect real accumulated fitness rather than
  // ramping up from zero on every chart load.
  const start =
    typeof req.query.start === "string"
      ? req.query.start
      : earliestActivityDate(activities) ?? plan?.startDate ?? todayIso();
  const end = typeof req.query.end === "string" ? req.query.end : todayIso();

  res.json(buildPmcSeries(dailyLoad, start, end));
});

router.get("/:athleteId/adaptation-events", (req, res) => {
  const events = Object.values(db.adaptationEvents)
    .filter((e) => e.athleteId === req.params.athleteId)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  res.json(events);
});

export default router;
