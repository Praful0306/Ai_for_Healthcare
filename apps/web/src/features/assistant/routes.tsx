import type { RouteObject } from "react-router-dom";
import { AssistantPage } from "@/features/assistant/AssistantPage";

export const routes: RouteObject[] = [
  { path: "/c/assistant", element: <AssistantPage /> },
  { path: "/a/assistant", element: <AssistantPage /> },
];
