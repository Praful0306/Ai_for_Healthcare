import type { RouteObject } from "react-router-dom";
import { AdminAshasPage } from "@/features/admin/AdminAshasPage";
import { AdminAuditPage } from "@/features/admin/AdminAuditPage";
import { AdminAutomationPage } from "@/features/admin/AdminAutomationPage";
import { AdminDoctorsPage } from "@/features/admin/AdminDoctorsPage";
import { AdminOverviewPage } from "@/features/admin/AdminOverviewPage";
import { AdminVoicePage } from "@/features/admin/AdminVoicePage";

export const routes: RouteObject[] = [
  { path: "/admin", element: <AdminOverviewPage /> },
  { path: "/admin/overview", element: <AdminOverviewPage /> },
  { path: "/admin/doctors", element: <AdminDoctorsPage /> },
  { path: "/admin/ashas", element: <AdminAshasPage /> },
  { path: "/admin/voice", element: <AdminVoicePage /> },
  { path: "/admin/automation", element: <AdminAutomationPage /> },
  { path: "/admin/audit", element: <AdminAuditPage /> },
];
