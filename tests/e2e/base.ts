import { test as base, expect, type Page } from "@playwright/test";

export { expect };
export const ORIGEN = "http://localhost:4180";

/** `test` con la red cerrada: todo lo que no sea la propia web (localhost:4180) se aborta, y se anota para que falle la prueba. */
export const test = base.extend<{ bloqueadas: string[] }>({
  bloqueadas: [[], { option: false }],
  context: async ({ context, bloqueadas }, use) => {
    await context.route("**/*", (ruta) => {
      const url = ruta.request().url();
      if (url.startsWith(ORIGEN)) return ruta.continue();
      bloqueadas.push(url);
      return ruta.abort();
    });
    await use(context);
    expect(bloqueadas, "la app no debe pedir nada fuera de su origen").toEqual([]);
  },
});

/** Asistente con una persona; `alergia` es el nombre visible del alérgeno (p. ej. "Leche") y se marca como "Alergia". */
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
