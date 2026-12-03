import { Minus, Plus, X } from "lucide-react";
import { OBSERVATION_UNITS, type ObservationCode } from "@contracts";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface VitalConfig {
  code: ObservationCode;
  step: number;
  defaultStart: number;
  min: number;
  max: number;
  decimals?: number;
}

export const WIZARD_VITALS: VitalConfig[] = [
  { code: "bp_systolic", step: 2, defaultStart: 120, min: 40, max: 260 },
  { code: "bp_diastolic", step: 2, defaultStart: 80, min: 20, max: 180 },
  { code: "temperature_c", step: 0.2, defaultStart: 37.0, min: 30, max: 45, decimals: 1 },
  { code: "spo2", step: 1, defaultStart: 98, min: 40, max: 100 },
  { code: "heart_rate", step: 2, defaultStart: 78, min: 20, max: 240 },
  { code: "resp_rate", step: 1, defaultStart: 18, min: 4, max: 80 },
  { code: "hemoglobin", step: 0.2, defaultStart: 11.5, min: 2, max: 22, decimals: 1 },
  { code: "blood_glucose_random", step: 5, defaultStart: 110, min: 20, max: 700 },
  { code: "weight_kg", step: 0.5, defaultStart: 55, min: 1, max: 250, decimals: 1 },
];

export interface VitalInputProps {
  config: VitalConfig;
  value: number | undefined;
  onChange: (next: number | undefined) => void;
  className?: string;
}

function roundVal(n: number, decimals = 0): number {
  const factor = 10 ** decimals;
  return Math.round(n * factor) / factor;
}

export function VitalInput({ config, value, onChange, className }: VitalInputProps) {
  const t = useT("asha");
  const label = t(`wizard.vitalNames.${config.code}`);
  const unit = OBSERVATION_UNITS[config.code];
  const decimals = config.decimals ?? 0;

  const adjust = (delta: number) => {
    const base = value ?? config.defaultStart;
    const next = roundVal(
      Math.min(config.max, Math.max(config.min, base + delta)),
      decimals,
    );
    onChange(next);
  };

  return (
    <div
      className={cn(
        "glass-card flex flex-col gap-3 p-4 transition-colors",
        value !== undefined && "border-[var(--primary)]/50 bg-[var(--primary)]/5",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={`vital-${config.code}`}
          className="text-base font-bold text-[var(--fg)]"
        >
          {label}
        </label>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-[var(--border)] px-2.5 py-0.5 text-xs font-bold text-[var(--muted)]">
            {unit}
          </span>
          {value !== undefined && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9 px-2 text-xs text-[var(--muted)]"
              onClick={() => onChange(undefined)}
              aria-label={t("wizard.clearVital")}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-[56px_1fr_56px] items-center gap-2.5">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-14 w-14 rounded-[12px] text-lg font-bold"
          aria-label={t("wizard.decreaseVital", { label })}
          onClick={() => adjust(-config.step)}
        >
          <Minus className="h-5 w-5" />
        </Button>

        <Input
          id={`vital-${config.code}`}
          type="number"
          inputMode="decimal"
          step={config.step}
          min={config.min}
          max={config.max}
          value={value ?? ""}
          onChange={(e) => {
            const raw = e.target.value;
            if (raw === "") {
              onChange(undefined);
              return;
            }
            const parsed = Number(raw);
            if (!Number.isNaN(parsed)) {
              onChange(parsed);
            }
          }}
          className="h-14 text-center font-mono text-2xl font-bold tabular-nums"
        />

        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-14 w-14 rounded-[12px] text-lg font-bold"
          aria-label={t("wizard.increaseVital", { label })}
          onClick={() => adjust(config.step)}
        >
          <Plus className="h-5 w-5" />
        </Button>
      </div>
    </div>
  );
}
