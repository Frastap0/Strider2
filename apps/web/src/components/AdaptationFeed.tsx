import type { AdaptationEvent } from "@strider2/shared";

const REASON_LABEL: Record<AdaptationEvent["reason"], string> = {
  missed_sessions: "Missed sessions",
  high_injury_risk_acwr: "Injury risk (ACWR)",
  overreached_low_tsb: "Overreached",
  ahead_of_plan: "Ahead of plan",
  illness_flag: "Illness flag",
};

export function AdaptationFeed({ events }: { events: AdaptationEvent[] }) {
  return (
    <div className="card">
      <h2>Plan adaptations</h2>
      {events.length === 0 ? (
        <p className="muted">No adaptations yet. Sync regularly and the plan will adjust as your training load changes.</p>
      ) : (
        <ul className="adaptation-feed">
          {events.map((e) => (
            <li key={e.id} className={`adaptation-feed__item adaptation-feed__item--${e.reason}`}>
              <div className="adaptation-feed__header">
                <span className="adaptation-feed__reason">{REASON_LABEL[e.reason]}</span>
                <span className="muted small">{e.date}</span>
              </div>
              <p>{e.description}</p>
              <p className="adaptation-feed__action">→ {e.action}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
