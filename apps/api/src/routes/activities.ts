import { Router } from "express";
import { db } from "../db.js";

const router: Router = Router();

router.get("/:athleteId", (req, res) => {
  const since = typeof req.query.since === "string" ? req.query.since : undefined;
  let activities = Object.values(db.activities).filter((a) => a.athleteId === req.params.athleteId);
  if (since) activities = activities.filter((a) => a.startTime >= since);
  activities.sort((a, b) => (a.startTime < b.startTime ? 1 : -1));
  res.json(activities);
});

export default router;
