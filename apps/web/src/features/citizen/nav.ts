import {
  Activity,
  Calendar,
  FileText,
  HeartPulse,
  Home,
  QrCode,
  Settings,
  Share2,
} from "lucide-react";
import type { NavItem } from "@/app/layouts";

export const nav: NavItem[] = [
  { to: "/c", labelKey: "nav.home", icon: Home, roles: ["citizen"] },
  { to: "/c/card", labelKey: "nav.card", icon: QrCode, roles: ["citizen"] },
  { to: "/c/records", labelKey: "nav.records", icon: FileText, roles: ["citizen"] },
  { to: "/c/vitals", labelKey: "nav.vitals", icon: Activity, roles: ["citizen"] },
  { to: "/c/appointments", labelKey: "nav.appointments", icon: Calendar, roles: ["citizen"] },
  { to: "/c/check", labelKey: "nav.check", icon: HeartPulse, roles: ["citizen"] },
  { to: "/c/share", labelKey: "nav.share", icon: Share2, roles: ["citizen"] },
  { to: "/c/settings", labelKey: "nav.settings", icon: Settings, roles: ["citizen"] },
];
