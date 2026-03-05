import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 9223,
    strictPort: false,
    proxy: {
      "/api/v1/admin": {
        target: "http://127.0.0.1:9381",
        changeOrigin: true,
      },
      "/api": {
        target: "http://127.0.0.1:9380",
        changeOrigin: true,
      },
      "/v1": {
        target: "http://127.0.0.1:9380",
        changeOrigin: true,
      },
    },
  },
});
