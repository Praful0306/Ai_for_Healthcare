import React, { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface LiquidGlassTabItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export interface LiquidGlassTabBarProps {
  items: LiquidGlassTabItem[];
  value?: string;
  onChange?: (id: string) => void;
  className?: string;
  ariaLabel?: string;
}

function rubberBandClamp(val: number, min: number, max: number, overscroll = 14): number {
  if (val < min) {
    const excess = min - val;
    return min - overscroll * (1 - Math.exp(-excess / 42));
  }
  if (val > max) {
    const excess = val - max;
    return max + overscroll * (1 - Math.exp(-excess / 42));
  }
  return val;
}

export function LiquidGlassTabBar({
  items,
  value: controlledValue,
  onChange,
  className = "",
  ariaLabel = "Navigation",
}: LiquidGlassTabBarProps) {
  const [internalId, setInternalId] = useState(items[0]?.id ?? "");
  const activeId = controlledValue !== undefined ? controlledValue : internalId;
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === activeId),
  );

  const barRef = useRef<HTMLDivElement>(null);
  const baseLayerRef = useRef<HTMLDivElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const restFillRef = useRef<HTMLDivElement>(null);
  const glassShellRef = useRef<HTMLDivElement>(null);
  const blueLayerRef = useRef<HTMLDivElement>(null);

  const gestureRef = useRef({
    downX: 0,
    downTime: 0,
    didDrag: false,
    startCenterX: 0,
  });

  const physicsRef = useRef({
    x: 0,
    vx: 0,
    targetX: 0,
    lift: 0,
    vLift: 0,
    targetLift: 0,
    dragging: false,
    initialized: false,
    barWidth: 0,
    barHeight: 54,
    padding: 5,
    slotWidth: 0,
    reducedMotion: false,
  });

  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      physicsRef.current.reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
    }
  }, []);

  const getTabCenter = useCallback((index: number, slotW: number, pad: number) => {
    return pad + (index + 0.5) * slotW;
  }, []);

  const measureGeometry = useCallback(() => {
    const bar = barRef.current;
    if (!bar) return null;
    const rect = bar.getBoundingClientRect();
    const padding = 5;
    const barWidth = rect.width;
    const barHeight = rect.height || 54;
    const innerWidth = Math.max(0, barWidth - padding * 2);
    const slotWidth = innerWidth / Math.max(1, items.length);
    return { barWidth, barHeight, padding, slotWidth };
  }, [items.length]);

  const applyDOM = useCallback((centerX: number, vx: number, lift: number) => {
    const p = physicsRef.current;
    const lens = lensRef.current;
    const baseLayer = baseLayerRef.current;
    const restFill = restFillRef.current;
    const glassShell = glassShellRef.current;
    const blueLayer = blueLayerRef.current;

    if (!p.slotWidth || !p.barWidth || !lens) return;

    const W = p.barWidth;
    const H = p.barHeight;
    const clampedLift = Math.max(0, Math.min(1.18, lift));
    const visualLift = Math.max(0, Math.min(1, lift));

    const restW = p.slotWidth;
    const restH = H - 8;
    const liftedW = p.slotWidth + 20;
    const liftedH = H + 14;

    const speed = p.reducedMotion ? 0 : Math.abs(vx);
    const velNorm = Math.min(1, speed / 1150);
    const velStretchX = 1 + velNorm * 0.25 * visualLift;
    const velSquashY = 1 - velNorm * 0.12 * visualLift;

    const w = (restW + (liftedW - restW) * clampedLift) * velStretchX;
    const h = Math.max(restH, (restH + (liftedH - restH) * clampedLift) * velSquashY);

    const bx = centerX - w / 2;
    const by = H / 2 - h / 2;

    lens.style.opacity = "1";
    lens.style.width = `${w.toFixed(2)}px`;
    lens.style.height = `${h.toFixed(2)}px`;
    lens.style.transform = `translate3d(${bx.toFixed(2)}px, ${by.toFixed(2)}px, 0)`;

    if (restFill) {
      restFill.style.opacity = `${Math.max(0, 1 - visualLift * 1.9).toFixed(3)}`;
    }
    if (glassShell) {
      glassShell.style.opacity = `${Math.min(1, visualLift * 1.25).toFixed(3)}`;
    }

    if (blueLayer) {
      const mag = p.reducedMotion ? 1 : 1 + 0.14 * visualLift;
      const tx = w / 2 - centerX * mag;
      const ty = h / 2 - (H / 2) * mag;
      blueLayer.style.width = `${W.toFixed(2)}px`;
      blueLayer.style.height = `${H.toFixed(2)}px`;
      blueLayer.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${mag.toFixed(4)})`;
    }

    if (baseLayer) {
      const r = Math.max(0, Math.min(w, h) / 2 - 0.05);
      const x1 = bx + r;
      const x2 = Math.max(x1, bx + w - r);
      const y1 = by;
      const y2 = by + h;

      baseLayer.style.clipPath = `path(evenodd, "M -120 -120 H ${(W + 120).toFixed(1)} V ${(H + 120).toFixed(1)} H -120 Z M ${x1.toFixed(2)} ${y1.toFixed(2)} H ${x2.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} H ${x1.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z")`;
    }
  }, []);

  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const step = (now: number) => {
      const prev = lastTimeRef.current ?? now;
      const dt = Math.min(0.032, Math.max(0.001, (now - prev) / 1000));
      lastTimeRef.current = now;

      const p = physicsRef.current;
      const posStiffness = p.dragging ? 540 : 280;
      const posDamping = p.dragging ? 31 : 20.5;
      const ax = (p.targetX - p.x) * posStiffness - p.vx * posDamping;
      p.vx += ax * dt;
      p.x += p.vx * dt;

      const liftStiffness = p.targetLift > p.lift ? 420 : 280;
      const liftDamping = p.targetLift > p.lift ? 23 : 22;
      const aLift = (p.targetLift - p.lift) * liftStiffness - p.vLift * liftDamping;
      p.vLift += aLift * dt;
      p.lift += p.vLift * dt;
      if (p.lift < 0) p.lift = 0;

      applyDOM(p.x, p.vx, p.lift);

      const settled =
        !p.dragging &&
        Math.abs(p.targetX - p.x) < 0.06 &&
        Math.abs(p.vx) < 0.35 &&
        Math.abs(p.targetLift - p.lift) < 0.002 &&
        Math.abs(p.vLift) < 0.015;

      if (settled) {
        p.x = p.targetX;
        p.vx = 0;
        p.lift = p.targetLift;
        p.vLift = 0;
        applyDOM(p.x, 0, p.lift);
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, [applyDOM]);

  useEffect(() => {
    const syncLayout = () => {
      const geo = measureGeometry();
      if (!geo || !geo.slotWidth) return;
      const p = physicsRef.current;
      p.barWidth = geo.barWidth;
      p.barHeight = geo.barHeight;
      p.padding = geo.padding;
      p.slotWidth = geo.slotWidth;

      const centerX = getTabCenter(activeIndex, geo.slotWidth, geo.padding);
      if (!p.initialized || p.reducedMotion) {
        p.x = centerX;
        p.targetX = centerX;
        p.initialized = true;
        applyDOM(centerX, 0, p.lift);
      } else if (!p.dragging) {
        p.targetX = centerX;
        startLoop();
      }
    };

    syncLayout();
    const ro = new ResizeObserver(syncLayout);
    if (barRef.current) ro.observe(barRef.current);
    return () => ro.disconnect();
  }, [activeIndex, applyDOM, getTabCenter, measureGeometry, startLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  const findNearestIndex = (x: number, slotW: number, pad: number) => {
    const rawIdx = Math.round((x - pad) / Math.max(1, slotW) - 0.5);
    return Math.max(0, Math.min(items.length - 1, rawIdx));
  };

  const commitTab = (index: number, withFlight = false) => {
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    const targetItem = items[clamped];
    if (!targetItem) return;

    const p = physicsRef.current;
    p.targetX = getTabCenter(clamped, p.slotWidth, p.padding);

    if (withFlight && !p.reducedMotion) {
      p.targetLift = 1;
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = window.setTimeout(() => {
        if (!physicsRef.current.dragging) {
          physicsRef.current.targetLift = 0;
          startLoop();
        }
      }, 210);
    }

    if (controlledValue === undefined) setInternalId(targetItem.id);
    onChange?.(targetItem.id);
    startLoop();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const bar = barRef.current;
    if (!bar) return;
    bar.setPointerCapture(e.pointerId);

    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }

    const geo = measureGeometry();
    const p = physicsRef.current;
    if (geo) {
      p.barWidth = geo.barWidth;
      p.barHeight = geo.barHeight;
      p.padding = geo.padding;
      p.slotWidth = geo.slotWidth;
    }

    const rect = bar.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const touchedIdx = findNearestIndex(localX, p.slotWidth, p.padding);
    const exactCenter = getTabCenter(touchedIdx, p.slotWidth, p.padding);

    p.dragging = true;
    p.targetLift = p.reducedMotion ? 0 : 1;
    p.targetX = exactCenter;

    gestureRef.current = {
      downX: e.clientX,
      downTime: performance.now(),
      didDrag: false,
      startCenterX: exactCenter,
    };

    startLoop();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physicsRef.current;
    if (!p.dragging) return;

    const deltaX = e.clientX - gestureRef.current.downX;
    if (!gestureRef.current.didDrag) {
      if (Math.abs(deltaX) <= 3) return;
      gestureRef.current.didDrag = true;
    }

    const minX = getTabCenter(0, p.slotWidth, p.padding);
    const maxX = getTabCenter(items.length - 1, p.slotWidth, p.padding);
    const nextX = gestureRef.current.startCenterX + deltaX;
    p.targetX = rubberBandClamp(nextX, minX, maxX, 14);
    startLoop();
  };

  const handlePointerUp = () => {
    const p = physicsRef.current;
    if (!p.dragging) return;
    p.dragging = false;

    const elapsed = performance.now() - gestureRef.current.downTime;
    const isQuickTap = !gestureRef.current.didDrag && elapsed < 240;

    const projectedX = gestureRef.current.didDrag ? p.targetX + p.vx * 0.03 : p.targetX;
    const targetIdx = findNearestIndex(projectedX, p.slotWidth, p.padding);

    if (isQuickTap) {
      commitTab(targetIdx, true);
    } else {
      p.targetLift = 0;
      commitTab(targetIdx, false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      commitTab((activeIndex + 1) % items.length, true);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      commitTab((activeIndex - 1 + items.length) % items.length, true);
    } else if (e.key === "Home") {
      e.preventDefault();
      commitTab(0, true);
    } else if (e.key === "End") {
      e.preventDefault();
      commitTab(items.length - 1, true);
    }
  };

  return (
    <div className={cn("relative inline-flex w-full max-w-[420px] select-none", className)}>
      <div
        ref={barRef}
        role="tablist"
        aria-label={ariaLabel}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={(e) => e.preventDefault()}
        className="relative flex h-[54px] w-full cursor-grab touch-none items-center rounded-full px-[5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] active:cursor-grabbing"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-full border border-[var(--border)] bg-white/75 backdrop-blur-xl dark:bg-slate-900/75"
          style={{
            boxShadow:
              "0 12px 30px -10px rgba(15, 23, 42, 0.22), inset 0 1px 1px rgba(255,255,255,0.85)",
          }}
        />

        <div
          ref={baseLayerRef}
          className="pointer-events-none absolute inset-0 z-10 flex items-center px-[5px]"
        >
          <div
            className="grid h-full w-full items-center"
            style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
          >
            {items.map((item, idx) => (
              <div
                key={item.id}
                role="tab"
                aria-selected={idx === activeIndex}
                className="flex h-full items-center justify-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <span className="flex items-center justify-center">{item.icon}</span>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div
          ref={lensRef}
          aria-hidden="true"
          style={{ opacity: 0 }}
          className="pointer-events-none absolute top-0 left-0 z-20 overflow-hidden rounded-full will-change-transform"
        >
          <div
            ref={restFillRef}
            className="absolute inset-0 rounded-full bg-[var(--primary)]/12"
            style={{ boxShadow: "inset 0 1px 1px rgba(255, 255, 255, 0.55)" }}
          />

          <div
            ref={blueLayerRef}
            style={{ transformOrigin: "0 0" }}
            className="absolute top-0 left-0 flex items-center px-[5px] will-change-transform"
          >
            <div
              className="grid h-full w-full items-center"
              style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
            >
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex h-full items-center justify-center gap-1.5 text-xs font-bold text-[#0F766E] dark:text-[#2DD4BF]"
                >
                  <span className="flex items-center justify-center">{item.icon}</span>
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div
            ref={glassShellRef}
            className="absolute inset-0 rounded-full opacity-0"
            style={{
              backdropFilter: "saturate(1.75) contrast(1.05) brightness(1.04)",
              WebkitBackdropFilter: "saturate(1.75) contrast(1.05) brightness(1.04)",
              background:
                "radial-gradient(ellipse at 50% 50%, rgba(255,255,255,0.03) 45%, rgba(255,255,255,0.14) 86%, rgba(255,255,255,0.26) 100%)",
              boxShadow:
                "0 8px 22px rgba(0, 0, 0, 0.18), inset 0 1.5px 2px rgba(255, 255, 255, 0.9)",
            }}
          >
            <div
              className="absolute inset-0 rounded-full opacity-65"
              style={{
                padding: "2px",
                background:
                  "linear-gradient(90deg, rgba(15,118,110,0.6) 0%, transparent 20%, transparent 80%, rgba(245,158,11,0.55) 100%)",
                WebkitMask:
                  "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
                WebkitMaskComposite: "xor",
                maskComposite: "exclude",
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default LiquidGlassTabBar;
