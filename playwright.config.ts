import { defineConfig, devices } from "@playwright/test";

/**
 * Tests de parcours dans un vrai navigateur, sur la version construite
 * (npm run build), servie en local. Les catalogues sont simulés dans les
 * tests : aucun appel réseau vers la BnF ou Google.
 * Lancer : npm run test:e2e
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4330",
    locale: "fr-FR",
    serviceWorkers: "block",
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"], browserName: "chromium" } },
    { name: "ordinateur", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: "node docs/maquettes/serve.mjs dist 4330",
    url: "http://localhost:4330",
    reuseExistingServer: true,
    env: { PORT: "4330" },
  },
});
