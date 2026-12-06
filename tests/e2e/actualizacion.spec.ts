import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, SW_DE_EMERGENCIA, test } from "./base";

const TIPOS: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm",
  ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json",
};
const PUERTO = 4182;
const BASE = `http://127.0.0.1:${PUERTO}`;
const CSS_NUEVO = "index-v2renombrado.css";

test.use({ origenes: [BASE] });

let servidor: Server;
let raiz = "";
let carpeta = "v1";

test.beforeAll(async () => {
  const dist = path.resolve("dist");
  if (!existsSync(path.join(dist, "sw.js"))) throw new Error("Falta dist/: lo construye el webServer de playwright.config.ts");
  raiz = mkdtempSync(path.join(tmpdir(), "menu-e2e-"));
  for (const v of ["v1", "v2"]) cpSync(dist, path.join(raiz, v), { recursive: true });

  // v2 = la misma web con otra caché y un asset renombrado: el index nuevo cita uno que el viejo no tenía y el viejo ya no existe.
  const v2 = path.join(raiz, "v2");
  const css = readdirSync(path.join(v2, "assets")).find((f) => /^index-.*\.css$/.test(f));
  if (!css) throw new Error("No hay index-*.css en dist/assets");
  renameSync(path.join(v2, "assets", css), path.join(v2, "assets", CSS_NUEVO));
  const cambiar = (archivo: string, f: (t: string) => string) => writeFileSync(path.join(v2, archivo), f(readFileSync(path.join(v2, archivo), "utf8")));
  cambiar("index.html", (t) => t.replaceAll(css, CSS_NUEVO).replace("</head>", "<!-- version-2 --></head>"));
  cambiar("sw.js", (t) => t.replaceAll(css, CSS_NUEVO).replace(/const CACHE = "[^"]+"/, 'const CACHE = "menu-e2e-v2"'));

  // max-age largo en todo: una versión nueva solo llega si el service worker se salta la caché HTTP.
  servidor = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    const base = path.join(raiz, carpeta);
    const ruta = path.join(base, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname));
    if (!ruta.startsWith(base) || !existsSync(ruta)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { "Content-Type": TIPOS[path.extname(ruta)] ?? "application/octet-stream", "Cache-Control": "max-age=600" });
    res.end(readFileSync(ruta));
  });
  await new Promise<void>((ok) => servidor.listen(PUERTO, "127.0.0.1", ok));
});
test.afterAll(async () => {
  await new Promise<void>((ok) => servidor.close(() => ok()));
  rmSync(raiz, { recursive: true, force: true });
});

test("una versión nueva se ofrece y, al recargar, la app abre con ella (aunque haya renombrado un asset)", async ({ page }) => {
  test.skip(SW_DE_EMERGENCIA, "SW de emergencia publicado");
  carpeta = "v1";
  await page.goto(BASE + "/");
  await expect(page.getByText("Paso 1 de 4")).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // ya controlada por el SW de la v1
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const esV2 = () => page.evaluate(() => document.head.innerHTML.includes("version-2")).catch(() => false);
  expect(await esV2()).toBe(false);

  carpeta = "v2";
  await page.reload();
  const franja = page.getByRole("status").filter({ hasText: "Hay una versión nueva." });
  await expect(franja).toBeVisible({ timeout: 15_000 });
  // Hasta pulsar «Recargar» la app sigue siendo la vieja.
  expect(await esV2()).toBe(false);

  await franja.getByRole("button", { name: "Recargar" }).click();
  await expect.poll(esV2, { timeout: 15_000 }).toBe(true);
  await expect(page.getByText("Paso 1 de 4")).toBeVisible();
  await expect(page.getByText("Hay una versión nueva.")).toHaveCount(0);
  // El CSS nuevo se cargó de verdad (no solo el index.html).
  const hoja = await page.evaluate(() => { const l = document.querySelector<HTMLLinkElement>("link[rel=stylesheet]"); return { href: l?.href ?? "", reglas: l?.sheet?.cssRules.length ?? 0 }; });
  expect(hoja.href).toContain(CSS_NUEVO);
  expect(hoja.reglas).toBeGreaterThan(0);
});
