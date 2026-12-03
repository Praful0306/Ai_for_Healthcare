import {
  formatRoleLabel,
  loadNotifications,
  logoutUser,
  searchPatients,
  setActivePath,
  setLanguage,
  store,
  subscribe,
  switchRole,
  triggerSyncNow
} from "../state/store.js";

const ROLE_LINKS = {
  asha: [
    { label: "Dashboard", path: "#/dashboard" },
    { label: "Patients", path: "#/patients" },
    { label: "Diagnosis", path: "#/diagnosis" },
    { label: "Heatmap", path: "#/heatmap" },
    { label: "Tasks", path: "#/tasks" },
    { label: "Reminders", path: "#/reminders" },
    { label: "Maternal Health", path: "#/maternal-health" },
    { label: "Immunization", path: "#/immunization" },
    { label: "Surveillance", path: "#/surveillance" },
    { label: "Gov Report", path: "#/gov-report" }
  ],
  patient: [
    { label: "Dashboard", path: "#/dashboard" },
    { label: "Upload Report", path: "#/upload-report" },
    { label: "Diagnosis", path: "#/diagnosis" },
    { label: "Doctor Access (Share Code)", path: "#/doctor-access" },
    { label: "Voice Booking", path: "#/voice-booking" }
  ],
  doctor: [
    { label: "Dashboard", path: "#/dashboard" },
    { label: "Patient Grid", path: "#/patient-grid" },
    { label: "Appointments", path: "#/appointments" },
    { label: "Access Patient (Share Code)", path: "#/access-patient" }
  ]
};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function mountNavbar(container, { onNavigate } = {}) {
  let notificationsOpen = false;
  let syncQueueOpen = false;
  let searchDebounceTimer = null;

  function isActiveLink(linkPath) {
    const currentHash = window.location.hash || "#/dashboard";
    const currentPath = window.location.pathname;
    return currentHash === linkPath || currentPath === linkPath;
  }

  function render() {
    const role = store.activeRole;
    const links = ROLE_LINKS[role] || [];
    const user = store.user;

    container.innerHTML = `
      <header data-component="navbar">
        <nav aria-label="Primary Navigation">
          <div class="rail-top">
            <div data-slot="brand">
              <a href="#/dashboard">Sahayak AI</a>
            </div>
            <a href="index.html" class="rail-hero-link">Hero</a>
          </div>

          <div data-slot="global-search">
            <label for="sahayak-global-search">Quick Patient Search</label>
            <input
              id="sahayak-global-search"
              type="search"
              placeholder="Name, phone, village, district..."
              value="${escapeHtml(store.searchQuery)}"
            />
            ${store.searchQuery.trim() ? `
              <div data-slot="search-results" role="region" aria-label="Patient search results">
                <p>Source: ${escapeHtml(store.searchSource || "searching")}</p>
                ${store.searchResults.length ? `
                  <ul>
                    ${store.searchResults.map((p) => `
                      <li>
                        <a href="#/patients/${escapeHtml(p.id)}">
                          ${escapeHtml(p.name)} — ${escapeHtml(p.phone || "No phone")} (${escapeHtml(p.village || "")}${p.district ? `, ${escapeHtml(p.district)}` : ""})
                        </a>
                      </li>
                    `).join("")}
                  </ul>
                ` : `<p>No matching patients found.</p>`}
              </div>
            ` : ""}
          </div>

          <span class="rail-section-label">Workspace</span>
          <ul data-slot="role-links">
            ${links.map((link) => {
              const active = isActiveLink(link.path);
              return `
                <li>
                  <a
                    href="${escapeHtml(link.path)}"
                    data-route="${escapeHtml(link.path)}"
                    ${active ? 'aria-current="page" data-active="true"' : 'data-active="false"'}
                  >${escapeHtml(link.label)}</a>
                </li>
              `;
            }).join("")}
          </ul>

          <div class="rail-footer">
            <div class="rail-row">
              <div data-slot="notifications">
                <button
                  type="button"
                  data-action="toggle-notifications"
                  aria-expanded="${notificationsOpen ? "true" : "false"}"
                >
                  Alerts (${store.unreadCount})
                </button>
                ${notificationsOpen ? `
                  <div data-slot="notifications-dropdown" role="region" aria-label="Notifications">
                    ${store.notifications.length ? `
                      <ul>
                        ${store.notifications.map((n) => `
                          <li data-read="${n.read ? "true" : "false"}">
                            <strong>[${escapeHtml(n.type || "alert")}]</strong>
                            <span>${escapeHtml(n.message || n.title || "")}</span>
                            <span>(${n.read ? "Read" : "Unread"})</span>
                          </li>
                        `).join("")}
                      </ul>
                    ` : `<p>No notifications.</p>`}
                  </div>
                ` : ""}
              </div>

              <div data-slot="sync-status">
                <button
                  type="button"
                  data-action="toggle-sync-queue"
                  aria-expanded="${syncQueueOpen ? "true" : "false"}"
                  data-online="${store.sync.online ? "true" : "false"}"
                >
                  ${store.sync.online ? "Online" : "Offline"} (${store.sync.queuedCount})
                </button>
                ${syncQueueOpen ? `
                  <div data-slot="sync-queue-panel" role="region" aria-label="Offline sync queue">
                    <p>Status: ${store.sync.online ? "Online" : "Offline"}</p>
                    <p>Pending actions: ${store.sync.queuedCount}</p>
                    <button
                      type="button"
                      class="btn-primary"
                      data-action="sync-now"
                      ${store.sync.syncing ? "disabled" : ""}
                    >
                      ${store.sync.syncing ? "Syncing..." : "Sync now"}
                    </button>
                    ${store.sync.lastSyncResult ? `
                      <p>
                        Last sync: ${store.sync.lastSyncResult.syncedCount} synced,
                        ${store.sync.lastSyncResult.errors.length} errors
                      </p>
                    ` : ""}
                    ${store.sync.queuedActions.length ? `
                      <ul>
                        ${store.sync.queuedActions.map((act) => `
                          <li>
                            <span>${escapeHtml(act.type)}</span>
                            <time>${escapeHtml(act.createdAt)}</time>
                          </li>
                        `).join("")}
                      </ul>
                    ` : `<p>Sync queue is empty.</p>`}
                  </div>
                ` : ""}
              </div>
            </div>

            <div data-slot="language-selector" class="rail-row">
              <label for="sahayak-language-select">Language</label>
              <select id="sahayak-language-select" data-action="change-language">
                <option value="en" ${store.language === "en" ? "selected" : ""}>English</option>
                <option value="hi" ${store.language === "hi" ? "selected" : ""}>Hindi</option>
                <option value="kn" ${store.language === "kn" ? "selected" : ""}>Kannada</option>
              </select>
            </div>

            <div data-slot="auth-controls">
              ${user ? `
                <span data-slot="user-identity">
                  ${escapeHtml(user.name)} · ${escapeHtml(formatRoleLabel(store.activeRole))}
                </span>
                <button type="button" data-action="logout">Logout</button>
              ` : `
                <a href="index.html" data-action="login">Sign in</a>
              `}
            </div>
          </div>
        </nav>
      </header>
    `;

    bindEvents();
  }

  function bindEvents() {
    container.querySelectorAll("a[data-route]").forEach((anchor) => {
      anchor.addEventListener("click", (e) => {
        e.preventDefault();
        const route = anchor.getAttribute("data-route");
        window.location.hash = route;
        setActivePath(route);
        if (onNavigate) onNavigate(route);
      });
    });

    const searchInput = container.querySelector("#sahayak-global-search");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        const val = e.target.value;
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => {
          searchPatients(val);
        }, 200);
      });
    }

    const notifBtn = container.querySelector('[data-action="toggle-notifications"]');
    if (notifBtn) {
      notifBtn.addEventListener("click", async () => {
        notificationsOpen = !notificationsOpen;
        if (notificationsOpen) {
          await loadNotifications();
        } else {
          render();
        }
      });
    }

    const syncBtn = container.querySelector('[data-action="toggle-sync-queue"]');
    if (syncBtn) {
      syncBtn.addEventListener("click", () => {
        syncQueueOpen = !syncQueueOpen;
        render();
      });
    }

    const syncNowBtn = container.querySelector('[data-action="sync-now"]');
    if (syncNowBtn) {
      syncNowBtn.addEventListener("click", () => {
        triggerSyncNow();
      });
    }

    const langSelect = container.querySelector('[data-action="change-language"]');
    if (langSelect) {
      langSelect.addEventListener("change", (e) => {
        setLanguage(e.target.value);
      });
    }

    const roleSwitch = container.querySelector('[data-action="switch-role"]');
    if (roleSwitch) {
      roleSwitch.addEventListener("change", (e) => {
        switchRole(e.target.value);
      });
    }

    const logoutBtn = container.querySelector('[data-action="logout"]');
    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        logoutUser();
      });
    }
  }

  const unsubscribe = subscribe(render);
  render();

  return () => {
    unsubscribe();
    clearTimeout(searchDebounceTimer);
  };
}

