import { defineConfig } from "@playwright/test";
import { TEST_KEY } from "./tests/support/database";

const DATABASE = "http://127.0.0.1:54399";

export default defineConfig({
  testDir: "e2e",
  use: {
    baseURL: "http://localhost:3000",
    viewport: { width: 360, height: 740 },
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: [
    { command: "npx tsx e2e/support-database.ts", url: DATABASE, env: { PORT: new URL(DATABASE).port }, reuseExistingServer: false },
    {
      command: "npm run start",
      url: "http://localhost:3000",
      reuseExistingServer: false,
      // Always the local test database, even when .env.local names a real one. For the same reason, never reuse a running server.
      env: { SUPABASE_URL: DATABASE, SUPABASE_SECRET_KEY: TEST_KEY, MAX_NEW_LINKS_PER_HOUR: "200" },
    },
  ],
});
