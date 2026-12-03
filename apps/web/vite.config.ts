import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function readEdgeSecret(mode: string): string {
  const rootDir = path.resolve(__dirname, "../..");
  const env = loadEnv(mode, rootDir, "");
  if (env.EDGE_SECRET) return env.EDGE_SECRET;
  const envFile = path.join(rootDir, ".env");
  if (fs.existsSync(envFile)) {
    const match = fs.readFileSync(envFile, "utf8").match(/^EDGE_SECRET=(.+)$/m);
    if (match?.[1]) return match[1].trim();
  }
  return process.env.EDGE_SECRET ?? "";
}

export default defineConfig(({ mode }) => {
  const edgeSecret = readEdgeSecret(mode);

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: "autoUpdate",
        manifest: {
          name: "Sahayak AI — Rural Health Platform",
          short_name: "Sahayak AI",
          description: "Multilingual rural health care loop for citizens, ASHAs, and doctors",
          theme_color: "#0F766E",
          background_color: "#F5F6F8",
          display: "standalone",
          start_url: "/",
          icons: [
            {
              src: "/icons/icon-192.svg",
              sizes: "192x192",
              type: "image/svg+xml",
            },
            {
              src: "/icons/icon-512.svg",
              sizes: "512x512",
              type: "image/svg+xml",
            },
          ],
        },
        workbox: {
          globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
          navigateFallbackDenylist: [/^\/api\//],
        },
      }),
    ],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
        "@contracts": path.resolve(__dirname, "../../packages/contracts/src/types.ts"),
        "@rules": path.resolve(__dirname, "../../packages/clinical-rules"),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            three: ["three"],
            gsap: ["gsap"],
            recharts: ["recharts"],
            react: ["react", "react-dom", "react-router-dom"],
          },
        },
      },
    },
    server: {
      allowedHosts: true,
      fs: {
        allow: ["../.."],
      },
      proxy: {
        "/api": {
          target: "http://127.0.0.1:8000",
          changeOrigin: true,
          configure: (proxy) => {
            proxy.on("proxyReq", (proxyReq) => {
              if (edgeSecret) {
                proxyReq.setHeader("X-Edge-Secret", edgeSecret);
              }
            });
          },
        },
      },
    },
  };
});
