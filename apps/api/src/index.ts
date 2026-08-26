import "dotenv/config";
import express from "express";
import cors from "cors";
import athletesRouter from "./routes/athletes.js";
import providersRouter from "./routes/providers.js";
import activitiesRouter from "./routes/activities.js";
import syncRouter from "./routes/sync.js";
import planRouter from "./routes/plan.js";
import oauthRouter from "./routes/oauth.js";

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.use("/api/athletes", athletesRouter);
app.use("/api/providers", providersRouter);
app.use("/api/activities", activitiesRouter);
app.use("/api/sync", syncRouter);
app.use("/api/plan", planRouter);
app.use("/api/oauth", oauthRouter);

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => {
  console.log(`Strider2 API listening on http://localhost:${port}`);
});
