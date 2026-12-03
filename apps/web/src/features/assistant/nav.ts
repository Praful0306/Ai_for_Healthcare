import { MessageSquareHeart } from "lucide-react";
import type { NavItem } from "@/app/layouts";

export const nav: NavItem[] = [
  {
    to: "/c/assistant",
    labelKey: "assistant:nav.assistant",
    icon: MessageSquareHeart,
    roles: ["citizen"],
  },
  {
    to: "/a/assistant",
    labelKey: "assistant:nav.assistant",
    icon: MessageSquareHeart,
    roles: ["asha"],
  },
];
