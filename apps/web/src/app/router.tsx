import { createBrowserRouter, Navigate, RouterProvider, type RouteObject } from "react-router-dom";
import { RequireAuth, RequireRole, RequireStatus } from "@/app/guards";
import { AdminLayout, AshaLayout, CitizenLayout, DoctorLayout } from "@/app/layouts";

interface RouteModule {
  routes?: RouteObject[];
}

const routeModules = import.meta.glob<RouteModule>("/src/features/*/routes.tsx", {
  eager: true,
});

const allRoutes: RouteObject[] = Object.values(routeModules).flatMap(
  (mod) => mod.routes ?? [],
);

const GATED_AUTH_PATHS = new Set([
  "/change-password",
  "/onboarding",
  "/doctor/apply",
  "/doctor/status",
]);

function hasPrefix(route: RouteObject, prefix: string): boolean {
  const p = route.path ?? "";
  return p === prefix || p.startsWith(`${prefix}/`);
}

const citizenRoutes = allRoutes.filter((r) => hasPrefix(r, "/c"));
const ashaRoutes = allRoutes.filter((r) => hasPrefix(r, "/a"));
const doctorRoutes = allRoutes.filter((r) => hasPrefix(r, "/d"));
const adminRoutes = allRoutes.filter((r) => hasPrefix(r, "/admin"));

const gatedAuthRoutes = allRoutes.filter(
  (r) => r.path && GATED_AUTH_PATHS.has(r.path),
);

const publicRoutes = allRoutes.filter(
  (r) =>
    !hasPrefix(r, "/c") &&
    !hasPrefix(r, "/a") &&
    !hasPrefix(r, "/d") &&
    !hasPrefix(r, "/admin") &&
    !(r.path && GATED_AUTH_PATHS.has(r.path)),
);

const router = createBrowserRouter([
  ...publicRoutes,
  {
    element: <RequireAuth />,
    children: gatedAuthRoutes,
  },
  {
    element: (
      <RequireAuth>
        <RequireStatus>
          <RequireRole roles={["citizen"]}>
            <CitizenLayout />
          </RequireRole>
        </RequireStatus>
      </RequireAuth>
    ),
    children: citizenRoutes,
  },
  {
    element: (
      <RequireAuth>
        <RequireStatus>
          <RequireRole roles={["asha"]}>
            <AshaLayout />
          </RequireRole>
        </RequireStatus>
      </RequireAuth>
    ),
    children: ashaRoutes,
  },
  {
    element: (
      <RequireAuth>
        <RequireStatus>
          <RequireRole roles={["doctor"]}>
            <DoctorLayout />
          </RequireRole>
        </RequireStatus>
      </RequireAuth>
    ),
    children: doctorRoutes,
  },
  {
    element: (
      <RequireAuth>
        <RequireStatus>
          <RequireRole roles={["admin"]}>
            <AdminLayout />
          </RequireRole>
        </RequireStatus>
      </RequireAuth>
    ),
    children: adminRoutes,
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
