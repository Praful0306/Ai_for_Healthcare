import type { RouteObject } from "react-router-dom";
import { AppointmentsPage } from "@/features/citizen/AppointmentsPage";
import { BookDoctorPage } from "@/features/citizen/BookDoctorPage";
import { CitizenHomePage } from "@/features/citizen/CitizenHomePage";
import { HealthCardPage } from "@/features/citizen/HealthCardPage";
import { RecordsPage } from "@/features/citizen/RecordsPage";
import { SettingsPage } from "@/features/citizen/SettingsPage";
import { SharingPage } from "@/features/citizen/SharingPage";
import { SymptomCheckPage } from "@/features/citizen/SymptomCheckPage";
import { VitalsPage } from "@/features/citizen/VitalsPage";

export const routes: RouteObject[] = [
  { path: "/c", element: <CitizenHomePage /> },
  { path: "/c/home", element: <CitizenHomePage /> },
  { path: "/c/card", element: <HealthCardPage /> },
  { path: "/c/records", element: <RecordsPage /> },
  { path: "/c/vitals", element: <VitalsPage /> },
  { path: "/c/check", element: <SymptomCheckPage /> },
  { path: "/c/appointments", element: <AppointmentsPage /> },
  { path: "/c/appointments/book", element: <BookDoctorPage /> },
  { path: "/c/share", element: <SharingPage /> },
  { path: "/c/settings", element: <SettingsPage /> },
];
