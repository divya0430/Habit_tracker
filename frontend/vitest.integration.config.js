import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Mounts the real app in jsdom and talks to a RUNNING Django backend (default http://127.0.0.1:8000/api).
// Run with:  npm run test:integration
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    environmentOptions: { jsdom: { url: "http://localhost:5173" } }, // an origin the backend's CORS list allows
    include: ["src/**/*.integration.test.jsx"],
    setupFiles: ["./src/test/setup.js"],
    testTimeout: 30000,
    env: { VITE_API_URL: process.env.VITE_API_URL || "http://127.0.0.1:8000/api" },
  },
});
