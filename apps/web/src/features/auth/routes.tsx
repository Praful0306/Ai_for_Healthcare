import { lazy, Suspense } from "react";
import type { RouteObject } from "react-router-dom";
import { LoadingState } from "@/components/common";
import { ChangePasswordPage } from "@/features/auth/ChangePasswordPage";
import {
  DoctorApplyPage,
  DoctorStatusPage,
  VerifyDoctorPage,
} from "@/features/auth/DoctorAuthPages";
import { LoginPage } from "@/features/auth/LoginPage";
import { OnboardingPage } from "@/features/auth/OnboardingPage";
import { SignupPage } from "@/features/auth/SignupPage";

const LandingPage = lazy(() =>
  import("@/features/auth/LandingPage").then((m) => ({ default: m.LandingPage })),
);

export const routes: RouteObject[] = [
  {
    path: "/",
    element: (
      <Suspense fallback={<LoadingState className="mx-auto max-w-4xl py-20" />}>
        <LandingPage />
      </Suspense>
    ),
  },
  { path: "/login", element: <LoginPage /> },
  { path: "/signup", element: <SignupPage /> },
  { path: "/verify/:code", element: <VerifyDoctorPage /> },
  { path: "/change-password", element: <ChangePasswordPage /> },
  { path: "/onboarding", element: <OnboardingPage /> },
  { path: "/doctor/apply", element: <DoctorApplyPage /> },
  { path: "/doctor/status", element: <DoctorStatusPage /> },
];
