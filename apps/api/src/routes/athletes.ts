import { Router } from "express";
import { z } from "zod";
import type { AthleteProfile, Goal, Sport } from "@strider2/shared";
import { db, persist } from "../db.js";

const router: Router = Router();

const SPORTS: Sport[] = ["running", "cycling", "swimming", "strength", "other"];

const createAthleteSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  sports: z.array(z.enum(SPORTS as [Sport, ...Sport[]])).min(1),
  maxHeartRate: z.number().positive().optional(),
  restingHeartRate: z.number().positive().optional(),
  thresholdHeartRate: z.number().positive().optional(),
  availableDaysPerWeek: z.number().int().min(1).max(7),
  availableHoursPerWeek: z.number().positive(),
});

router.post("/", (req, res) => {
  const parsed = createAthleteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const id = `athlete_${Date.now().toString(36)}`;
  const athlete: AthleteProfile = { id, ...parsed.data };
  db.athletes[id] = athlete;
  persist();
  res.status(201).json(athlete);
});

router.get("/:id", (req, res) => {
  const athlete = db.athletes[req.params.id];
  if (!athlete) return res.status(404).json({ error: "Athlete not found" });
  res.json(athlete);
});

router.get("/", (_req, res) => {
  res.json(Object.values(db.athletes));
});

const createGoalSchema = z.object({
  sport: z.enum(SPORTS as [Sport, ...Sport[]]),
  eventName: z.string().min(1),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "eventDate must be YYYY-MM-DD"),
  priority: z.enum(["A", "B", "C"]),
  targetDescription: z.string().optional(),
});

router.post("/:id/goals", (req, res) => {
  const athlete = db.athletes[req.params.id];
  if (!athlete) return res.status(404).json({ error: "Athlete not found" });

  const parsed = createGoalSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const id = `goal_${Date.now().toString(36)}`;
  const goal: Goal = { id, athleteId: athlete.id, ...parsed.data };
  db.goals[id] = goal;
  persist();
  res.status(201).json(goal);
});

router.get("/:id/goals", (req, res) => {
  const goals = Object.values(db.goals).filter((g) => g.athleteId === req.params.id);
  res.json(goals);
});

export default router;
