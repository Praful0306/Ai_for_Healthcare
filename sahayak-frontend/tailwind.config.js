/** @type {import('tailwindcss').Config} */

/* ─────────────────────────────────────────────────────────────────────────────
   Sahayak AI · design tokens
   Colour theory: 60 / 30 / 10.
     60 %  porcelain neutrals (canvas, surface, line, ink)
     30 %  "care" teal, hue 174°: trust, clinical calm
     10 %  "saffron" coral, hue 16° (the split-complement of teal): action, warmth
   Roles form a split-complementary triad around that base:
     patient = care teal · doctor = cobalt (225°) · ASHA = saffron
   The `brand` / `role` scales point at CSS variables that change with
   <html data-role="…">, so every screen tints itself to the signed-in role.
   ──────────────────────────────────────────────────────────────────────────── */

const scale = (name) =>
  Object.fromEntries(
    [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((s) => [
      s,
      `rgb(var(--${name}-${s}) / <alpha-value>)`,
    ]),
  )

const v = (name) => `rgb(var(--${name}) / <alpha-value>)`

export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx,js,jsx}"],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: { "2xl": "1400px" },
    },
    extend: {
      colors: {
        /* shadcn semantic tokens (HSL vars in index.css) */
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))" },
        secondary: { DEFAULT: "hsl(var(--secondary))", foreground: "hsl(var(--secondary-foreground))" },
        destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))" },
        muted: { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
        accent: { DEFAULT: "hsl(var(--accent))", foreground: "hsl(var(--accent-foreground))" },
        popover: { DEFAULT: "hsl(var(--popover))", foreground: "hsl(var(--popover-foreground))" },
        card: { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" },

        /* 60 % neutrals */
        canvas: v("canvas"),
        surface: { DEFAULT: v("surface"), 2: v("surface-2"), 3: v("surface-3"), card: v("surface"), border: v("line") },
        line: { DEFAULT: v("line"), strong: v("line-strong") },
        ink: { DEFAULT: v("ink"), 2: v("ink-2"), 3: v("ink-3"), 4: v("ink-4") },

        /* 30 % / 10 % fixed hues */
        care: scale("care"),
        saffron: scale("saffron"),
        cobalt: scale("cobalt"),

        /* role-aware scale (follows <html data-role>) */
        brand: scale("role"),
        role: scale("role"),

        risk: {
          emergency: "#DC2626",
          high: "#EA580C",
          medium: "#D97706",
          low: "#16A34A",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        "4xl": "2rem",
      },
      fontFamily: {
        sans: ["Figtree", "Noto Sans Devanagari", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["'Bricolage Grotesque'", "Figtree", "ui-sans-serif", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "monospace"],
        devanagari: ["'Noto Sans Devanagari'", "sans-serif"],
      },
      boxShadow: {
        soft: "0 1px 2px rgb(11 31 36 / 0.04), 0 4px 16px -6px rgb(11 31 36 / 0.08)",
        lift: "0 2px 4px rgb(11 31 36 / 0.04), 0 18px 40px -16px rgb(11 31 36 / 0.18)",
        float: "0 30px 80px -28px rgb(11 31 36 / 0.28), 0 6px 18px -8px rgb(11 31 36 / 0.10)",
        ring: "0 0 0 4px rgb(var(--role-500) / 0.16)",
      },
      transitionTimingFunction: {
        "out-expo": "cubic-bezier(0.16, 1, 0.3, 1)",
        "out-quart": "cubic-bezier(0.25, 1, 0.5, 1)",
        spring: "cubic-bezier(0.34, 1.56, 0.64, 1)",
        "in-out-smooth": "cubic-bezier(0.65, 0, 0.35, 1)",
      },
      keyframes: {
        "accordion-down": { from: { height: "0" }, to: { height: "var(--radix-accordion-content-height)" } },
        "accordion-up": { from: { height: "var(--radix-accordion-content-height)" }, to: { height: "0" } },
        "pulse-ring": {
          "0%, 100%": { opacity: "1", transform: "scale(1)" },
          "50%": { opacity: "0.4", transform: "scale(1.15)" },
        },
        float: { "0%, 100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-8px)" } },
        shimmer: { "0%": { backgroundPosition: "-200% 0" }, "100%": { backgroundPosition: "200% 0" } },
        marquee: { from: { transform: "translateX(0)" }, to: { transform: "translateX(-50%)" } },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "pulse-ring": "pulse-ring 2s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        float: "float 3s ease-in-out infinite",
        shimmer: "shimmer 2s linear infinite",
        marquee: "marquee 40s linear infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
}
