import { Navigate, type RouteObject } from "react-router-dom";
import { AshaAccessCodePage } from "@/features/asha/pages/AshaAccessCodePage";
import { AshaPatientHubPage } from "@/features/asha/pages/AshaPatientHubPage";
import { AshaPatientsPage } from "@/features/asha/pages/AshaPatientsPage";
import { AshaReferralsPage } from "@/features/asha/pages/AshaReferralsPage";
import { AshaRegisterPatientPage } from "@/features/asha/pages/AshaRegisterPatientPage";
import { AshaTodayPage } from "@/features/asha/pages/AshaTodayPage";
import { VisitWizardPage } from "@/features/asha/pages/VisitWizardPage";

export const routes: RouteObject[] = [
  { path: "/a", element: <Navigate to="/a/today" replace /> },
  { path: "/a/today", element: <AshaTodayPage /> },
  { path: "/a/patients", element: <AshaPatientsPage /> },
  { path: "/a/patients/new", element: <AshaRegisterPatientPage /> },
  { path: "/a/patients/:patientId", element: <AshaPatientHubPage /> },
  { path: "/a/visit/:patientId", element: <VisitWizardPage /> },
  { path: "/a/referrals", element: <AshaReferralsPage /> },
  { path: "/a/access-code/:patientId", element: <AshaAccessCodePage /> },
];
