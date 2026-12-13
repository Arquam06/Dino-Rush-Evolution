import { defineConfig } from "vite";

export default defineConfig({
  // Relative base ensures assets resolve on root domains and GitHub Pages subpaths (e.g. /dino-rush/)
  base: "./",
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://localhost:3000",
        ws: true,
      },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
