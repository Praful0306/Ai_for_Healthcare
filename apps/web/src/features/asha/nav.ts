import { CalendarCheck, Send, UserPlus, Users } from "lucide-react";
import type { NavItem } from "@/app/layouts";

export const nav: NavItem[] = [
  { to: "/a/today", labelKey: "asha:nav.today", icon: CalendarCheck, roles: ["asha"] },
  { to: "/a/patients", labelKey: "asha:nav.patients", icon: Users, roles: ["asha"] },
  { to: "/a/patients/new", labelKey: "asha:nav.register", icon: UserPlus, roles: ["asha"] },
  { to: "/a/referrals", labelKey: "asha:nav.referrals", icon: Send, roles: ["asha"] },
];
