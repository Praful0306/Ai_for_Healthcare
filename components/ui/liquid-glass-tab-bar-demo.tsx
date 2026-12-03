import React, { useState } from "react";
import { LiquidGlassTabBar } from "@/components/ui/liquid-glass-tab-bar";

export function DemoOne() {
  const [activeTab, setActiveTab] = useState("home");
  const [scene, setScene] = useState<"wallpaper" | "light">("wallpaper");

  return (
    <div className="flex w-full max-w-2xl flex-col items-center gap-4 p-4">
      <div
        className="relative flex h-[280px] w-full flex-col items-center justify-center overflow-hidden rounded-[32px] border border-zinc-200/80 px-5 shadow-md dark:border-zinc-800"
        style={
          scene === "wallpaper"
            ? {
                backgroundColor: "#0a0a0c",
                backgroundImage: [
                  "radial-gradient(ellipse 68% 95% at 68% 12%, rgba(255,255,255,0.95) 0%, rgba(228,228,231,0.75) 36%, rgba(63,63,70,0.35) 62%, transparent 78%)",
                  "radial-gradient(ellipse 52% 72% at 14% 72%, rgba(255,255,255,0.28) 0%, rgba(161,161,170,0.16) 44%, transparent 72%)",
                  "radial-gradient(ellipse 46% 65% at 88% 82%, rgba(255,255,255,0.48) 0%, rgba(113,113,122,0.22) 48%, transparent 75%)",
                ].join(", "),
              }
            : {
                backgroundColor: "#e4e4e7",
                backgroundImage:
                  "radial-gradient(circle at 22% 24%, #ffffff 0%, transparent 52%), radial-gradient(circle at 78% 76%, #a1a1aa 0%, transparent 56%)",
              }
        }
      >
        <LiquidGlassTabBar value={activeTab} onChange={setActiveTab} />

        <div className="absolute bottom-4 flex gap-1 rounded-full bg-black/55 p-1 text-xs font-medium text-white backdrop-blur-md">
          <button
            type="button"
            onClick={() => setScene("wallpaper")}
            className={`cursor-pointer rounded-full px-3 py-1 transition ${
              scene === "wallpaper"
                ? "bg-white text-zinc-950"
                : "text-white/80 hover:text-white"
            }`}
          >
            Dark Glass
          </button>
          <button
            type="button"
            onClick={() => setScene("light")}
            className={`cursor-pointer rounded-full px-3 py-1 transition ${
              scene === "light"
                ? "bg-white text-zinc-950"
                : "text-white/80 hover:text-white"
            }`}
          >
            Light Studio
          </button>
        </div>
      </div>

      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Hold on any tab to lift the Liquid Glass lens, or drag quickly across tabs.
      </p>
    </div>
  );
}

export default DemoOne;

