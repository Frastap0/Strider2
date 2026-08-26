import type { PlanWeek, Workout } from "@strider2/shared";

const STATUS_LABEL: Record<Workout["status"], string> = {
  planned: "",
  completed: "✓",
  missed: "✗",
  modified: "~",
};

const PHASE_LABEL: Record<PlanWeek["phase"], string> = {
  base: "Base",
  build: "Build",
  peak: "Peak",
  taper: "Taper",
  race: "Race",
  recovery: "Recovery",
};

function WorkoutRow({ workout }: { workout: Workout }) {
  return (
    <div className={`workout workout--${workout.status} workout--${workout.type}`}>
      <span className="workout__date">{workout.date.slice(5)}</span>
      <span className="workout__sport">{workout.sport}</span>
      <span className="workout__title">{workout.title}</span>
      <span className="workout__duration">{workout.targetDurationMin > 0 ? `${workout.targetDurationMin} min` : "—"}</span>
      <span className="workout__status">{STATUS_LABEL[workout.status]}</span>
    </div>
  );
}

export function WeekPlan({ week }: { week: PlanWeek }) {
  return (
    <div className="week-card">
      <div className="week-card__header">
        <span className={`phase-badge phase-badge--${week.phase}`}>{PHASE_LABEL[week.phase]}</span>
        <span className="week-card__range">Week of {week.weekStart}</span>
        <span className="week-card__load">{week.plannedLoad} load pts</span>
      </div>
      <div className="week-card__workouts">
        {week.workouts.map((w) => (
          <WorkoutRow key={w.id} workout={w} />
        ))}
      </div>
    </div>
  );
}
