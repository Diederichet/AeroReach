import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
export default defineConfig({
  base: process.env.NODE_ENV === "production" ? "/aeroreach/" : "/",
  plugins: [react()],
  test: { include: ["tests/unit/**/*.test.ts"] },
});
