import { ShieldCheck } from "lucide-react";
import type { Patient } from "@contracts";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { QrCode } from "@/components/common/QrCode";

export interface HealthIdCardProps {
  patient: Patient;
  className?: string;
}

export function HealthIdCard({ patient, className }: HealthIdCardProps) {
  const t = useT("common");

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-[18px] border border-[#22C3B2]/35 bg-gradient-to-br from-[#0D524C] via-[#0B393B] to-[#08171D] p-6 text-white shadow-[0_24px_48px_-14px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] transition-transform duration-300 hover:-translate-y-0.5",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-14 -right-14 h-48 w-48 rounded-full bg-[#DDB371]/18 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -left-12 h-44 w-44 rounded-full bg-[#22C3B2]/16 blur-3xl"
      />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold tracking-wider uppercase">
            <ShieldCheck className="h-3.5 w-3.5 text-[#FCD34D]" />
            <span>{t("appName")}</span>
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight">{patient.full_name}</h2>
            <p className="font-mono text-sm font-semibold tracking-widest text-[#FCD34D] tabular-nums">
              {t("healthId")}: {patient.health_id}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {patient.village_name && (
              <span className="rounded-full bg-white/15 px-2.5 py-1">
                {t("village")}: {patient.village_name}
              </span>
            )}
            {patient.blood_group && (
              <span className="rounded-full bg-white/15 px-2.5 py-1">
                {t("bloodGroup")}: {patient.blood_group}
              </span>
            )}
            {patient.is_pregnant && (
              <span className="rounded-full bg-[#F59E0B]/30 px-2.5 py-1 font-semibold text-[#FEF3C7]">
                {patient.gestation_weeks
                  ? t("pregnant", { weeks: patient.gestation_weeks })
                  : t("pregnantShort")}
              </span>
            )}
          </div>
        </div>
        <div className="shrink-0 self-start sm:self-center">
          <QrCode value={patient.health_id} size={104} />
        </div>
      </div>
    </div>
  );
}
