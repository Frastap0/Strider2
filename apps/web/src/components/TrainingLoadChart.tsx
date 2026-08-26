import type { TrainingLoadPoint } from "@strider2/shared";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface Props {
  points: TrainingLoadPoint[];
}

export function TrainingLoadChart({ points }: Props) {
  if (points.length === 0) {
    return <p className="muted">No load data yet — sync a provider to populate this chart.</p>;
  }

  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={24} />
        <YAxis tick={{ fontSize: 11 }} />
        <Tooltip
          contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", fontSize: 12 }}
          labelStyle={{ color: "var(--text)" }}
        />
        <Area type="monotone" dataKey="tsb" name="Form (TSB)" fill="var(--accent-soft)" stroke="none" />
        <Line type="monotone" dataKey="ctl" name="Fitness (CTL)" stroke="var(--accent)" dot={false} strokeWidth={2} />
        <Line type="monotone" dataKey="atl" name="Fatigue (ATL)" stroke="var(--warn)" dot={false} strokeWidth={2} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
