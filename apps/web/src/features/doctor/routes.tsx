import { Navigate, type RouteObject } from "react-router-dom";
import { DoctorAccessPage } from "@/features/doctor/pages/DoctorAccessPage";
import { DoctorAppointmentsPage } from "@/features/doctor/pages/DoctorAppointmentsPage";
import { DoctorAshasPage } from "@/features/doctor/pages/DoctorAshasPage";
import { DoctorAvailabilityPage } from "@/features/doctor/pages/DoctorAvailabilityPage";
import { DoctorDashboardPage } from "@/features/doctor/pages/DoctorDashboardPage";
import { DoctorGrantsPage } from "@/features/doctor/pages/DoctorGrantsPage";
import { DoctorReferralsPage } from "@/features/doctor/pages/DoctorReferralsPage";
import { DoctorReviewQueuePage } from "@/features/doctor/pages/DoctorReviewQueuePage";
import { Patient360Page } from "@/features/doctor/pages/Patient360Page";
import { ReferralDetailPage } from "@/features/doctor/pages/ReferralDetailPage";

export const routes: RouteObject[] = [
  { path: "/d", element: <Navigate to="/d/dashboard" replace /> },
  { path: "/d/dashboard", element: <DoctorDashboardPage /> },
  { path: "/d/referrals", element: <DoctorReferralsPage /> },
  { path: "/d/referrals/:id", element: <ReferralDetailPage /> },
  { path: "/d/access", element: <DoctorAccessPage /> },
  { path: "/d/grants", element: <DoctorGrantsPage /> },
  { path: "/d/patients/:id", element: <Patient360Page /> },
  { path: "/d/review", element: <DoctorReviewQueuePage /> },
  { path: "/d/appointments", element: <DoctorAppointmentsPage /> },
  { path: "/d/availability", element: <DoctorAvailabilityPage /> },
  { path: "/d/ashas", element: <DoctorAshasPage /> },
];
