import { test, expect } from "@playwright/test";
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";

const TIPOS: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm",
  ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json",
};
const PUERTO = 4182;

let servidor: Server;
let carpeta = "";

test.beforeAll(async () => {
  const dist = path.resolve("dist");
  if (!existsSync(path.join(dist, "sw.js"))) throw new Error("Falta dist/: lo construye el webServer de playwright.config.ts");
  const raiz = mkdtempSync(path.join(tmpdir(), "menu-e2e-"));
  // v2 = la misma web con otro sw.js (otra caché) y una marca en el index.html.
  for (const v of ["v1", "v2"]) cpSync(dist, path.join(raiz, v), { recursive: true });
  const sw = path.join(raiz, "v2", "sw.js");
  writeFileSync(sw, readFileSync(sw, "utf8").replace(/const CACHE = "[^"]+"/, 'const CACHE = "menu-e2e-v2"'));
  const index = path.join(raiz, "v2", "index.html");
  writeFileSync(index, readFileSync(index, "utf8").replace("</head>", "<!-- version-2 --></head>"));
  carpeta = "v1";
  // max-age largo en todo: una versión nueva solo llega si el service worker se salta la caché HTTP.
  servidor = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    const ruta = path.join(raiz, carpeta, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname));
    if (!ruta.startsWith(path.join(raiz, carpeta)) || !existsSync(ruta)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { "Content-Type": TIPOS[path.extname(ruta)] ?? "application/octet-stream", "Cache-Control": "max-age=600" });
    res.end(readFileSync(ruta));
  });
  await new Promise<void>((ok) => servidor.listen(PUERTO, ok));
});
test.afterAll(() => new Promise<void>((ok) => servidor.close(() => ok())));

test("una versión nueva se ofrece y, al recargar, la app abre con ella", async ({ page }) => {
  const base = `http://localhost:${PUERTO}`;
  await page.goto(base + "/");
  await expect(page.getByText("Paso 1 de 4")).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // ya controlada por el SW de la v1
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  expect(await page.evaluate(() => document.head.innerHTML.includes("version-2"))).toBe(false);

  carpeta = "v2";
  await page.reload();
  const franja = page.getByRole("status").filter({ hasText: "Hay una versión nueva." });
  await expect(franja).toBeVisible({ timeout: 15_000 });
  // Hasta pulsar «Recargar» la app sigue siendo la vieja.
  expect(await page.evaluate(() => document.head.innerHTML.includes("version-2"))).toBe(false);

  await franja.getByRole("button", { name: "Recargar" }).click();
  await expect.poll(() => page.evaluate(() => document.head.innerHTML.includes("version-2")).catch(() => false), { timeout: 15_000 }).toBe(true);
  await expect(page.getByText("Paso 1 de 4")).toBeVisible();
  await expect(page.getByText("Hay una versión nueva.")).toHaveCount(0);
});
