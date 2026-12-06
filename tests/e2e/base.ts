import { test as base, expect, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import path from "node:path";

export { expect };
export const ORIGEN = "http://localhost:4180";

/** Con un `public/sw.js` de emergencia publicado (README, «Si una versión publicada se rompe») no hay service worker normal: las pruebas que lo necesitan se saltan para no bloquear el despliegue del arreglo. Ruta desde la raíz del repo. */
export const SW_DE_EMERGENCIA = existsSync(path.resolve(import.meta.dirname, "../../public/sw.js"));

/** `test` con la red cerrada: todo lo que no sea la propia web se aborta y, al acabar, la prueba falla si se pidió algo. `origenes` son los permitidos (por defecto, solo localhost:4180). */
export const test = base.extend<{ bloqueadas: string[]; origenes: string[] }>({
  origenes: [[ORIGEN], { option: true }],
  bloqueadas: async ({}, use) => { await use([]); },
  context: async ({ context, bloqueadas, origenes }, use) => {
    await context.route("**/*", (ruta) => {
      const url = ruta.request().url();
      if (origenes.includes(new URL(url).origin)) return ruta.continue();
      bloqueadas.push(url);
      return ruta.abort();
    });
    await use(context);
    expect(bloqueadas, "la app no debe pedir nada fuera de su origen").toEqual([]);
  },
});

/** Asistente con una persona; `alergia` es el nombre visible del alérgeno (p. ej. "Leche") y se marca como "Alergia". `abrir`: ir antes a la página de inicio. */
export async function hacerAsistente(page: Page, nombre = "Ana", alergia: string | null = "Leche", abrir = true) {
  if (abrir) await page.goto("/");
  await expect(page.getByText("Paso 1 de 4")).toBeVisible();
  await page.getByRole("textbox", { name: "Nombre" }).fill(nombre);
  await page.getByRole("spinbutton", { name: "Edad" }).fill("34");
  await page.getByRole("button", { name: "Añadir persona" }).click();
  await page.getByRole("button", { name: "Siguiente" }).click();
  await expect(page.getByText("Paso 2 de 4")).toBeVisible();
  if (alergia) {
    const grupo = page.getByRole("radiogroup", { name: `${alergia} para ${nombre}` });
    await grupo.getByRole("radio", { name: "Alergia" }).check({ force: true });
    await expect(grupo.getByRole("radio", { name: "Alergia" })).toBeChecked();
  }
  await page.getByRole("button", { name: "Siguiente" }).click();
  await page.getByRole("button", { name: "Siguiente" }).click();
  await page.getByRole("button", { name: "Crear mi semana" }).click();
  await expect(page.getByRole("button", { name: "Crear la semana" })).toBeVisible();
}

export async function crearSemana(page: Page) {
  await page.getByRole("button", { name: "Crear la semana" }).click();
  await expect(page.getByRole("heading", { name: "Tu semana" })).toBeAttached({ timeout: 30_000 });
}

/** Nombres de los platos de la semana, en orden. */
export const platos = (page: Page) => page.locator("a[href^='#receta/']").allInnerTexts();

/** Frases «Contiene: …» de la semana y de cada receta (se abre una a una y se vuelve a la semana). */
export async function frasesContiene(page: Page): Promise<string[]> {
  const frases = new Set<string>();
  const leer = async () => { for (const t of await page.getByText(/Contiene:/).allInnerTexts()) frases.add(t); };
  await leer();
  const enlaces = page.locator("a[href^='#receta/']");
  const total = await enlaces.count();
  expect(total).toBeGreaterThan(5);
  const vistos = new Set<string>();
  for (let i = 0; i < total; i++) {
    const href = await enlaces.nth(i).getAttribute("href");
    if (!href || vistos.has(href)) continue;
    vistos.add(href);
    await enlaces.nth(i).click();
    await expect(page.getByText("Revisa siempre la etiqueta.")).toBeVisible();
    await leer();
    await page.getByRole("button", { name: "Volver a la semana" }).first().click();
    await expect(page.getByRole("heading", { name: "Tu semana" })).toBeAttached();
  }
  return [...frases];
}
