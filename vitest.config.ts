import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { fileURLToPath } from "node:url";

// See vite.config.ts: bare __dirname is what Vite's native config loader warns
// about, and import.meta.dirname is not available there.
const projectRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    // Stand-ins for the server settings in supabase/functions/_shared/private-sources.ts.
    env: {
      UNLISTED_SOURCE_A_NAME: "DealerA",
      UNLISTED_SOURCE_A_LIST_URL: "https://dealer-a.example/shares",
      UNLISTED_SOURCE_B_NAME: "DealerB",
      UNLISTED_SOURCE_B_LIST_URL: "https://dealer-b.example/price-list/",
      UNLISTED_SOURCE_B_COMPANY_URL: "https://dealer-b.example/companies",
    },
  },
  resolve: {
    alias: { "@": path.resolve(projectRoot, "./src") },
  },
});
