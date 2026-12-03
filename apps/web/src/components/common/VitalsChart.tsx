import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { OBSERVATION_UNITS, type Observation, type ObservationCode } from "@contracts";
import { fmtDate } from "@/lib/format";
import { getAppLanguage } from "@/lib/i18n-core";
import { useTheme } from "@/app/theme";
import { cn } from "@/lib/utils";

const NORMAL_BANDS: Partial<Record<ObservationCode, [number, number]>> = {
  bp_systolic: [90, 139],
  bp_diastolic: [60, 89],
  heart_rate: [60, 100],
  temperature_c: [36.1, 37.5],
  spo2: [95, 100],
  resp_rate: [12, 20],
  blood_glucose_random: [70, 140],
  blood_glucose_fasting: [70, 100],
  hemoglobin: [11, 16],
};

export interface VitalsChartProps {
  observations: Observation[];
  code: ObservationCode;
  className?: string;
  height?: number;
}

export function VitalsChart({
  observations,
  code,
  className,
  height = 220,
}: VitalsChartProps) {
  const { theme } = useTheme();
  const lang = getAppLanguage();
  const strokeColor = theme === "dark" ? "#2DD4BF" : "#0F766E";
  const axisColor = theme === "dark" ? "#94A3B8" : "#64748B";
  const unit = OBSERVATION_UNITS[code] ?? "";
  const band = NORMAL_BANDS[code];

  const data = observations
    .filter((o) => o.code === code && typeof o.value_num === "number")
    .sort((a, b) => new Date(a.observed_at).getTime() - new Date(b.observed_at).getTime())
    .map((o) => ({
      date: fmtDate(o.observed_at, lang),
      value: o.value_num as number,
    }));

  if (data.length === 0) {
    return (
      <div
        className={cn(
          "glass-card flex items-center justify-center p-6 text-sm text-[var(--muted)]",
          className,
        )}
        style={{ height }}
      >
        {code.replace(/_/g, " ")} ({unit}) — —
      </div>
    );
  }

  return (
    <div className={cn("glass-card glass-interactive p-4", className)}>
      <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--sand)]">
        <span>{code.replace(/_/g, " ")}</span>
        <span className="font-mono text-[var(--muted)]">{unit}</span>
      </div>
      <div style={{ width: "100%", height }}>
        <ResponsiveContainer>
          <AreaChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
            <defs>
              <linearGradient id={`vital-${code}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={strokeColor} stopOpacity={0.38} />
                <stop offset="95%" stopColor={strokeColor} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke={axisColor} />
            <YAxis tick={{ fontSize: 11 }} stroke={axisColor} domain={["auto", "auto"]} />
            <Tooltip
              contentStyle={{
                borderRadius: 12,
                border: "1px solid var(--border-strong)",
                background: "var(--card-solid)",
                color: "var(--fg)",
                fontSize: 12,
                boxShadow: "var(--glass-shadow)",
              }}
            />
            {band && (
              <ReferenceArea
                y1={band[0]}
                y2={band[1]}
                fill="#16A34A"
                fillOpacity={0.09}
                ifOverflow="extendDomain"
              />
            )}
            <Area
              type="monotone"
              dataKey="value"
              stroke={strokeColor}
              strokeWidth={2.5}
              fill={`url(#vital-${code})`}
              dot={{ r: 3.5, fill: strokeColor }}
              activeDot={{ r: 5.5, fill: "#F59E0B" }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
