import { useQuery } from "@tanstack/react-query";
import type { Patient, PatientSummary } from "@contracts";
import { useAuth } from "@/lib/auth";
import { apiFetch } from "@/lib/http";

export function useSelfPatient() {
  const { me } = useAuth();

  const patientsQuery = useQuery({
    queryKey: ["citizen", "patients"],
    queryFn: () => apiFetch<Patient[]>("GET", "/me/patients"),
  });

  const patient =
    patientsQuery.data?.find((p) => p.id === me?.self_patient_id) ??
    patientsQuery.data?.[0] ??
    null;

  const summaryQuery = useQuery({
    queryKey: ["citizen", "summary", patient?.id],
    queryFn: () => apiFetch<PatientSummary>("GET", `/patients/${patient!.id}/summary`),
    enabled: Boolean(patient?.id),
  });

  return {
    patient,
    patients: patientsQuery.data ?? [],
    summary: summaryQuery.data ?? null,
    isLoading: patientsQuery.isLoading || (Boolean(patient?.id) && summaryQuery.isLoading),
    error: patientsQuery.error ?? summaryQuery.error ?? null,
    refetch: () => {
      void patientsQuery.refetch();
      void summaryQuery.refetch();
    },
  };
}
