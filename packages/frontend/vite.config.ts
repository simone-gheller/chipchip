import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { nodePolyfills } from "vite-plugin-node-polyfills";

export default defineConfig({
  optimizeDeps: {
    // simple-peer trascina un albero di dipendenze CJS profondo; senza
    // includerlo esplicitamente Vite lo scopre a runtime un pezzo alla
    // volta e ri-ottimizza più volte durante lo stesso caricamento,
    // invalidando i moduli già serviti (es. react-router-dom) a metà.
    include: ["simple-peer"],
  },
  plugins: [
    // simple-peer assume globals in stile Node (Buffer/process/stream) che
    // Vite non fornisce di default nel bundle browser.
    nodePolyfills({ include: ["events", "stream", "buffer", "process", "util"] }),
    react(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "chipchip",
        short_name: "chipchip",
        description: "Segna chip e puntate al poker tra amici",
        theme_color: "#0b0e14",
        background_color: "#0b0e14",
        display: "standalone",
        icons: [
          {
            src: "icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
    }),
  ],
});
