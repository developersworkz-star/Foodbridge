import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  build: {
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        // Heavy libraries get their own files so the first page only downloads what it needs.
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return undefined;
          if (/recharts|d3-|victory-vendor/.test(id)) return "charts";
          if (/leaflet/.test(id)) return "maps";
          if (/firebase/.test(id)) return "firebase";
          if (/react-dom|react-router|[\\/]react[\\/]|scheduler/.test(id)) return "react";
          return undefined;
        },
      },
    },
  },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
