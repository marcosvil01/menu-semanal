import { readFileSync } from "node:fs";
import { crearSemana, expect, hacerAsistente, platos, test } from "./base";

test("descargar la copia, borrar todo y cargarla devuelve la semana", async ({ page }) => {
  await hacerAsistente(page, "Ana", "Leche");
  await crearSemana(page);
  const antes = await platos(page);
  expect(antes.length).toBeGreaterThan(5);

  await page.getByRole("button", { name: "Más", exact: true }).click();
  await page.getByRole("link", { name: "Tus datos" }).click();
  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Descargar copia" }).click(),
  ]);
  const archivo = await descarga.path();
  expect(descarga.suggestedFilename()).toMatch(/^menu-semanal-\d{4}-\d{2}-\d{2}\.json$/);
  expect(JSON.parse(readFileSync(archivo, "utf8"))).toBeTruthy();

  await page.getByRole("button", { name: "Volver" }).click();
  await page.getByRole("button", { name: "Borrar todos mis datos" }).click();
  await page.getByRole("button", { name: "Sí, borrar todo" }).click();
  await expect(page.getByText("Paso 1 de 4")).toBeVisible();

  // Desde el asistente vacío no hay acceso a «Tus datos»: se crea otro hogar para llegar a Más y cargar la copia ahí.
  await hacerAsistente(page, "Luis", null, false);
  await page.getByRole("button", { name: "Más", exact: true }).click();
  await page.getByRole("link", { name: "Tus datos" }).click();
  await page.locator("input[type=file]").setInputFiles(archivo);
  await page.getByRole("dialog").getByRole("button", { name: "Cargar copia" }).click();
  await expect(page.getByText("Copia cargada.")).toBeVisible();

  await page.getByRole("button", { name: "Semana", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Tu semana" })).toBeAttached();
  expect(await platos(page)).toEqual(antes);
});
