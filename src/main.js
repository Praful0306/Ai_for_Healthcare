import { mountDashboard } from "./components/Dashboard.js";
import { mountNavbar } from "./components/Navbar.js";
import { mountRouteView } from "./components/RouteViews.js";
import { mountShaderBackground } from "./components/ShaderBackground.js";
import {
  initSession,
  loadNotifications,
  loadPatientsCache,
  refreshSyncState,
  setActivePath
} from "./state/store.js";

async function bootstrapApp() {
  mountShaderBackground(document.getElementById("shader-bg"));
  const navRoot = document.getElementById("navbar-root");
  const viewRoot = document.getElementById("view-root");

  let unmountView = null;

  function renderRoute(route) {
    const target = route || window.location.hash || "#/dashboard";
    setActivePath(target);

    if (unmountView) {
      unmountView();
      unmountView = null;
    }

    if (target.startsWith("#/dashboard") || target === "" || target === "#/") {
      unmountView = mountDashboard(viewRoot, { onNavigate: renderRoute });
    } else {
      unmountView = mountRouteView(viewRoot, target);
    }
  }

  mountNavbar(navRoot, { onNavigate: renderRoute });

  window.addEventListener("hashchange", () => renderRoute(window.location.hash));
  window.addEventListener("online", () => refreshSyncState());
  window.addEventListener("offline", () => refreshSyncState());

  await initSession();
  await Promise.allSettled([
    loadPatientsCache(),
    loadNotifications(),
    refreshSyncState()
  ]);

  renderRoute(window.location.hash || "#/dashboard");
}

bootstrapApp();

