import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import type { Role } from "@contracts";
import { roleHome, useAuth } from "@/lib/auth";
import { LoadingState } from "@/components/common/LoadingState";

export function RequireAuth({ children }: { children?: React.ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return (
      <div className="mx-auto max-w-4xl py-16">
        <LoadingState />
      </div>
    );
  }

  if (status === "anonymous") {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}

export function RequireStatus({ children }: { children?: React.ReactNode }) {
  const { me } = useAuth();
  const location = useLocation();

  if (!me) {
    return <Navigate to="/login" replace />;
  }

  if (me.must_change_password && location.pathname !== "/change-password") {
    return <Navigate to="/change-password" replace />;
  }

  if (me.role === "citizen" && !me.onboarding_complete && location.pathname !== "/onboarding") {
    return <Navigate to="/onboarding" replace />;
  }

  if (
    me.role === "doctor" &&
    me.doctor_verification_status !== "APPROVED" &&
    location.pathname !== "/doctor/apply" &&
    location.pathname !== "/doctor/status"
  ) {
    return (
      <Navigate
        to={me.doctor_verification_status ? "/doctor/status" : "/doctor/apply"}
        replace
      />
    );
  }

  return children ? <>{children}</> : <Outlet />;
}

export function RequireRole({
  roles,
  children,
}: {
  roles: Role[];
  children?: React.ReactNode;
}) {
  const { me } = useAuth();

  if (!me) {
    return <Navigate to="/login" replace />;
  }

  if (!roles.includes(me.role)) {
    return <Navigate to={roleHome(me.role)} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}
