import { defineConfig } from "@playwright/test";

const PUERTO = 4180;
const claro = { colorScheme: "light" as const };
const oscuro = { colorScheme: "dark" as const };
const movil = { viewport: { width: 390, height: 844 }, hasTouch: true };
const escritorio = { viewport: { width: 1440, height: 900 } };

// El service worker solo se registra en producción: las pruebas corren contra `vite preview`, no contra `vite dev`.
export default defineConfig({
  testDir: "tests/e2e",
  // En serie: la prueba de rendimiento mide tiempos y no puede competir por la CPU con otros navegadores.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  // En CI también se genera el informe HTML (playwright-report/), que el workflow sube si algo falla.
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: { baseURL: `http://localhost:${PUERTO}`, browserName: "chromium", trace: "retain-on-failure" },
  projects: [
    { name: "móvil-claro", use: { ...movil, ...claro } },
    { name: "móvil-oscuro", use: { ...movil, ...oscuro } },
    { name: "escritorio-claro", use: { ...escritorio, ...claro } },
    { name: "escritorio-oscuro", use: { ...escritorio, ...oscuro } },
  ],
  webServer: {
    command: `pnpm build && pnpm preview --port ${PUERTO} --strictPort`,
    url: `http://localhost:${PUERTO}`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
