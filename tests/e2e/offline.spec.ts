import { crearSemana, expect, hacerAsistente, SW_DE_EMERGENCIA, test } from "./base";

test("sin red: la app abre y genera una semana", async ({ page, context }) => {
  test.skip(SW_DE_EMERGENCIA, "SW de emergencia publicado");
  await hacerAsistente(page, "Ana", null);
  await crearSemana(page); // ya hay semana guardada; la rehacemos sin red más abajo

  await page.evaluate(() => navigator.serviceWorker.ready);
  // La primera página no está controlada hasta una recarga si el worker se activó después.
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  // El wasm de HiGHS lo pide el worker de generación: sin red tiene que salir de la caché del service worker.
  const wasm: { url: string; delSW: boolean }[] = [];
  context.on("response", (r) => { if (/highs-.*.wasm/.test(r.url())) wasm.push({ url: r.url(), delSW: r.fromServiceWorker() }); });

  await context.setOffline(true);
  const respuesta = await page.reload();
  expect(respuesta?.fromServiceWorker(), "la página sin red la sirve el service worker").toBe(true);
  // El estado vive en IndexedDB del mismo contexto: tras recargar sale Semana, no el asistente.
  await expect(page.getByRole("heading", { name: "Tu semana" })).toBeAttached();

  await page.getByRole("button", { name: "Rehacer lo no fijado" }).click();
  await expect(page.getByText("Preparando tu semana…")).toBeHidden({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Tu semana" })).toBeAttached();
  await expect(page.locator("a[href^='#receta/']").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Rehacer lo no fijado" })).toBeEnabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(wasm.length, "al generar sin red, el worker pidió highs-*.wasm").toBeGreaterThan(0);
  expect(wasm.filter((w) => !w.delSW), "highs-*.wasm no salió del service worker").toEqual([]);

  // Las otras pantallas también abren sin red.
  await page.getByRole("button", { name: "Compra", exact: true }).click();
  await expect(page.getByRole("checkbox").first()).toBeVisible();
});
