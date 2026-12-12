/// <reference types="vitest/config" />
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The gateway's default HTTP_CORS_ORIGINS admits http://localhost:3000, so the
// dev server keeps that port.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  server: { port: 3000, strictPort: true },
  build: {
    rolldownOptions: {
      output: {
        // Libraries change less often than the console, so they get their own
        // long-cached chunks.
        advancedChunks: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: "radix", test: /node_modules[\\/](@radix-ui|radix-ui|@floating-ui|cmdk|react-remove-scroll|vaul)[\\/]/ },
            { name: "vendor", test: /node_modules[\\/](@tanstack|zustand|lucide-react|sonner|react-resizable-panels|clsx|tailwind-merge|class-variance-authority)[\\/]/ },
          ],
        },
      },
    },
  },
  preview: { port: 3000, strictPort: true },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
