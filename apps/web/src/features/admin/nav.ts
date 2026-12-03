import { Activity, ClipboardList, LayoutDashboard, PhoneCall, Stethoscope, Users } from "lucide-react";
import type { NavItem } from "@/app/layouts";

export const nav: NavItem[] = [
  { to: "/admin", labelKey: "nav.overview", icon: LayoutDashboard, roles: ["admin"] },
  { to: "/admin/doctors", labelKey: "nav.doctors", icon: Stethoscope, roles: ["admin"] },
  { to: "/admin/ashas", labelKey: "nav.ashas", icon: Users, roles: ["admin"] },
  { to: "/admin/voice", labelKey: "nav.voice", icon: PhoneCall, roles: ["admin"] },
  { to: "/admin/automation", labelKey: "nav.automation", icon: Activity, roles: ["admin"] },
  { to: "/admin/audit", labelKey: "nav.audit", icon: ClipboardList, roles: ["admin"] },
];
