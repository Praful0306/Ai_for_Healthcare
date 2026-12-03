import {
  Calendar,
  ClipboardCheck,
  Clock,
  Inbox,
  KeyRound,
  LayoutDashboard,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { NavItem } from "@/app/layouts";

export const nav: NavItem[] = [
  { to: "/d/dashboard", labelKey: "doctor:nav.dashboard", icon: LayoutDashboard, roles: ["doctor"] },
  { to: "/d/referrals", labelKey: "doctor:nav.referrals", icon: Inbox, roles: ["doctor"] },
  { to: "/d/access", labelKey: "doctor:nav.access", icon: KeyRound, roles: ["doctor"] },
  { to: "/d/grants", labelKey: "doctor:nav.grants", icon: ShieldCheck, roles: ["doctor"] },
  { to: "/d/review", labelKey: "doctor:nav.review", icon: ClipboardCheck, roles: ["doctor"] },
  { to: "/d/appointments", labelKey: "doctor:nav.appointments", icon: Calendar, roles: ["doctor"] },
  { to: "/d/availability", labelKey: "doctor:nav.availability", icon: Clock, roles: ["doctor"] },
  { to: "/d/ashas", labelKey: "doctor:nav.ashas", icon: Users, roles: ["doctor"] },
];
