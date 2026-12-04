/* eslint-disable @typescript-eslint/ban-ts-comment -- untyped port of the design's vanilla JS */
// @ts-nocheck
/**
 * Vanilla JS Liquid Glass Tab Bar, ported from the HEALTHCARE design
 * (src/components/LiquidGlassTabBar.js). Spring-physics draggable & clickable
 * liquid-glass role selector for the landing navbar.
 *
 * Changes from the design: listeners take an optional AbortSignal, and the returned
 * cleanup also removes the generated markup so the container can be mounted again
 * (React StrictMode mounts effects twice in development).
 */

export type LandingRole = "asha" | "patient" | "doctor"

const ROLE_TABS = [
  {
    id: "asha",
    label: "ASHA Worker",
    icon: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm-6.5 17.5c0-3.3 3.1-5.5 6.5-5.5s6.5 2.2 6.5 5.5c0 .8-.7 1.5-1.5 1.5H7c-.8 0-1.5-.7-1.5-1.5Z"/></svg>`
  },
  {
    id: "patient",
    label: "Patient",
    icon: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12 21s-7-4.4-9.3-8.5C.8 9.1 2.7 4.8 6.8 4.2c2.2-.3 4.2.8 5.2 2.4 1-1.6 3-2.7 5.2-2.4 4.1.6 6 4.9 4.1 8.3C19 16.6 12 21 12 21Z"/></svg>`
  },
  {
    id: "doctor",
    label: "Doctor",
    icon: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M10 3h4c1.1 0 2 .9 2 2v3h3c1.1 0 2 .9 2 2v4c0 1.1-.9 2-2 2h-3v3c0 1.1-.9 2-2 2h-4c-1.1 0-2-.9-2-2v-3H5c-1.1 0-2-.9-2-2v-4c0-1.1.9-2 2-2h3V5c0-1.1.9-2 2-2Z"/></svg>`
  }
];

function rubberBandClamp(val, min, max, overscroll = 12) {
  if (val < min) return min - overscroll * (1 - Math.exp(-(min - val) / 42));
  if (val > max) return max + overscroll * (1 - Math.exp(-(val - max) / 42));
  return val;
}

export function mountLiquidGlassTabBar(
  container: HTMLElement | null,
  { onSelect, signal }: { onSelect?: (role: LandingRole) => void; signal?: AbortSignal } = {}
): () => void {
  if (!container) return () => {};

  const items = ROLE_TABS;
  let activeIndex = 0;
  const listen = { signal };

  container.innerHTML = `
    <div class="lg-tab-wrap" role="tablist" aria-label="Role Navigation" tabindex="0">
      <div class="lg-tab-base-glass" aria-hidden="true">
        <div class="lg-tab-spec"></div>
      </div>
      <div class="lg-tab-base-layer">
        <div class="lg-tab-grid" style="grid-template-columns: repeat(${items.length}, minmax(0, 1fr))">
          ${items.map((item, idx) => `
            <div class="lg-tab-item" role="tab" aria-selected="${idx === 0 ? "true" : "false"}">
              ${item.icon}
              <span>${item.label}</span>
            </div>
          `).join("")}
        </div>
      </div>
      <div class="lg-tab-lens" aria-hidden="true">
        <div class="lg-tab-rest-fill"></div>
        <div class="lg-tab-active-layer">
          <div class="lg-tab-grid" style="grid-template-columns: repeat(${items.length}, minmax(0, 1fr))">
            ${items.map((item) => `
              <div class="lg-tab-item lg-tab-item-active">
                ${item.icon}
                <span>${item.label}</span>
              </div>
            `).join("")}
          </div>
        </div>
        <div class="lg-tab-shell">
          <div class="lg-tab-ring"></div>
          <div class="lg-tab-chroma"></div>
        </div>
      </div>
    </div>
  `;

  const bar = container.querySelector(".lg-tab-wrap");
  const baseLayer = container.querySelector(".lg-tab-base-layer");
  const lens = container.querySelector(".lg-tab-lens");
  const restFill = container.querySelector(".lg-tab-rest-fill");
  const glassShell = container.querySelector(".lg-tab-shell");
  const activeLayer = container.querySelector(".lg-tab-active-layer");

  const p = {
    x: 0, vx: 0, targetX: 0,
    lift: 0, vLift: 0, targetLift: 0,
    dragging: false, initialized: false,
    barWidth: 0, barHeight: 46, padding: 4, slotWidth: 0,
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches
  };
  const gesture = { downX: 0, downTime: 0, didDrag: false, startCenterX: 0 };
  let raf = null;
  let lastTime = null;
  let settleTimer = null;
  let destroyed = false;

  const getTabCenter = (idx) => p.padding + (idx + 0.5) * p.slotWidth;
  const findNearest = (x) => Math.max(0, Math.min(items.length - 1, Math.round((x - p.padding) / Math.max(1, p.slotWidth) - 0.5)));

  const measure = () => {
    const rect = bar.getBoundingClientRect();
    p.barWidth = rect.width;
    p.barHeight = rect.height || 46;
    p.slotWidth = Math.max(0, p.barWidth - p.padding * 2) / items.length;
  };

  const applyDOM = (centerX, vx, lift) => {
    if (!p.slotWidth || !p.barWidth) return;
    const W = p.barWidth;
    const H = p.barHeight;
    const clampedLift = Math.max(0, Math.min(1.18, lift));
    const visualLift = Math.max(0, Math.min(1, lift));

    const restW = p.slotWidth;
    const restH = H - 8;
    const liftedW = p.slotWidth + 18;
    const liftedH = H + 14;

    const speed = p.reducedMotion ? 0 : Math.abs(vx);
    const velNorm = Math.min(1, speed / 1150);
    const w = (restW + (liftedW - restW) * clampedLift) * (1 + velNorm * 0.25 * visualLift);
    const h = Math.max(restH, (restH + (liftedH - restH) * clampedLift) * (1 - velNorm * 0.12 * visualLift));
    const bx = centerX - w / 2;
    const by = H / 2 - h / 2;

    lens.style.opacity = "1";
    lens.style.width = `${w.toFixed(2)}px`;
    lens.style.height = `${h.toFixed(2)}px`;
    lens.style.transform = `translate3d(${bx.toFixed(2)}px, ${by.toFixed(2)}px, 0)`;

    restFill.style.opacity = `${Math.max(0, 1 - visualLift * 1.9).toFixed(3)}`;
    glassShell.style.opacity = `${Math.min(1, visualLift * 1.25).toFixed(3)}`;

    const mag = p.reducedMotion ? 1 : 1 + 0.14 * visualLift;
    const tx = w / 2 - centerX * mag;
    const ty = h / 2 - (H / 2) * mag;
    activeLayer.style.width = `${W.toFixed(2)}px`;
    activeLayer.style.height = `${H.toFixed(2)}px`;
    activeLayer.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${mag.toFixed(4)})`;

    const r = Math.max(0, Math.min(w, h) / 2 - 0.05);
    const x1 = bx + r;
    const x2 = Math.max(x1, bx + w - r);
    const y1 = by;
    const y2 = by + h;
    baseLayer.style.clipPath = `path(evenodd, "M -120 -120 H ${(W + 120).toFixed(1)} V ${(H + 120).toFixed(1)} H -120 Z M ${x1.toFixed(2)} ${y1.toFixed(2)} H ${x2.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} H ${x1.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z")`;
  };

  const startLoop = () => {
    if (raf !== null || destroyed) return;
    lastTime = performance.now();
    const step = (now) => {
      if (destroyed) { raf = null; return; }
      const dt = Math.min(0.032, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const posK = p.dragging ? 540 : 280;
      const posD = p.dragging ? 31 : 20.5;
      p.vx += ((p.targetX - p.x) * posK - p.vx * posD) * dt;
      p.x += p.vx * dt;

      const liftK = p.targetLift > p.lift ? 420 : 280;
      const liftD = p.targetLift > p.lift ? 23 : 22;
      p.vLift += ((p.targetLift - p.lift) * liftK - p.vLift * liftD) * dt;
      p.lift = Math.max(0, p.lift + p.vLift * dt);

      applyDOM(p.x, p.vx, p.lift);

      if (!p.dragging && Math.abs(p.targetX - p.x) < 0.06 && Math.abs(p.vx) < 0.35 && Math.abs(p.targetLift - p.lift) < 0.002 && Math.abs(p.vLift) < 0.015) {
        p.x = p.targetX; p.vx = 0; p.lift = p.targetLift; p.vLift = 0;
        applyDOM(p.x, 0, p.lift);
        raf = null;
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };

  const syncLayout = () => {
    if (destroyed) return;
    measure();
    if (!p.slotWidth) return;
    const cx = getTabCenter(activeIndex);
    if (!p.initialized) {
      p.x = cx; p.targetX = cx; p.initialized = true;
      applyDOM(cx, 0, p.lift);
    } else if (!p.dragging) {
      p.targetX = cx;
      startLoop();
    }
  };

  const commitTab = (idx, withFlight = false) => {
    activeIndex = Math.max(0, Math.min(items.length - 1, idx));
    bar.querySelectorAll('[role="tab"]').forEach((el, i) => el.setAttribute("aria-selected", i === activeIndex ? "true" : "false"));
    p.targetX = getTabCenter(activeIndex);
    if (withFlight) {
      p.targetLift = 1;
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        if (!p.dragging) { p.targetLift = 0; startLoop(); }
      }, 210);
    }
    startLoop();
    if (onSelect) onSelect(items[activeIndex].id);
  };

  bar.addEventListener("pointerdown", (e) => {
    bar.setPointerCapture(e.pointerId);
    clearTimeout(settleTimer);
    measure();
    const localX = e.clientX - bar.getBoundingClientRect().left;
    const idx = findNearest(localX);
    const cx = getTabCenter(idx);
    p.dragging = true;
    p.targetLift = 1;
    p.targetX = cx;
    gesture.downX = e.clientX;
    gesture.downTime = performance.now();
    gesture.didDrag = false;
    gesture.startCenterX = cx;
    startLoop();
  }, listen);

  bar.addEventListener("pointermove", (e) => {
    if (!p.dragging) return;
    const dx = e.clientX - gesture.downX;
    if (!gesture.didDrag) {
      if (Math.abs(dx) <= 3) return;
      gesture.didDrag = true;
    }
    p.targetX = rubberBandClamp(gesture.startCenterX + dx, getTabCenter(0), getTabCenter(items.length - 1), 12);
    startLoop();
  }, listen);

  const endPointer = () => {
    if (!p.dragging) return;
    p.dragging = false;
    const isQuickTap = !gesture.didDrag && performance.now() - gesture.downTime < 240;
    const projectedX = gesture.didDrag ? p.targetX + p.vx * 0.03 : p.targetX;
    const idx = findNearest(projectedX);
    if (isQuickTap) {
      commitTab(idx, true);
    } else {
      p.targetLift = 0;
      commitTab(idx, false);
    }
  };

  bar.addEventListener("pointerup", endPointer, listen);
  bar.addEventListener("pointercancel", endPointer, listen);
  bar.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); commitTab((activeIndex + 1) % items.length, true); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); commitTab((activeIndex - 1 + items.length) % items.length, true); }
  }, listen);

  const ro = new ResizeObserver(syncLayout);
  ro.observe(bar);
  syncLayout();

  return () => {
    if (destroyed) return;
    destroyed = true;
    ro.disconnect();
    if (raf !== null) cancelAnimationFrame(raf);
    raf = null;
    clearTimeout(settleTimer);
    container.innerHTML = "";
  };
}
