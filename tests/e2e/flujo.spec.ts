import { crearSemana, expect, hacerAsistente, test } from "./base";

test("asistente con alergia a la leche, semana sin leche, compra y despensa", async ({ page }) => {
  await hacerAsistente(page, "Ana", "Leche");
  await crearSemana(page);

  // Ninguna comida dice que contiene leche (ni siquiera entre otros alérgenos).
  const contiene = /Contiene:.*leche/i;
  await expect(page.getByText(contiene)).toHaveCount(0);

  // Abrir cada receta de la semana: tampoco ahí.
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
    await expect(page.getByText(contiene)).toHaveCount(0);
    await page.getByRole("button", { name: "Volver a la semana" }).first().click();
    await expect(page.getByRole("heading", { name: "Tu semana" })).toBeAttached();
  }

  // El catálogo del repo no trae precios, así que comprar no deja sobrantes: se apunta una cebolla en la despensa para ver que la compra la descuenta, no la borra.
  await page.getByRole("button", { name: "Más", exact: true }).click();
  await page.getByRole("link", { name: "Despensa" }).click();
  await page.getByRole("combobox", { name: "Ingrediente" }).fill("Cebolla");
  await page.getByRole("textbox", { name: "Cantidad (g)", exact: true }).fill("5000");
  await page.getByRole("button", { name: "Añadir", exact: true }).click();
  const cantidad = page.getByRole("textbox", { name: "Cantidad (g) de Cebolla" });
  await expect(cantidad).toHaveValue(/5\.?000/);
  await page.getByRole("button", { name: "Volver" }).click();

  // Compra: tachar una línea y «Ya he comprado».
  await page.getByRole("button", { name: "Compra", exact: true }).click();
  const primera = page.getByRole("checkbox").first();
  await primera.check();
  await expect(primera).toBeChecked();
  await page.getByRole("button", { name: "Ya he comprado" }).click();
  await page.getByRole("button", { name: "Sí, ya lo he comprado" }).click();
  await expect(page.getByText("Compra hecha: tu despensa ya está al día.")).toBeVisible();

  await page.getByRole("button", { name: "Más", exact: true }).click();
  await page.getByRole("link", { name: "Despensa" }).click();
  await expect(page.getByText("Tu despensa está vacía")).toHaveCount(0);
  await expect(cantidad).toBeVisible();
  await expect(cantidad).not.toHaveValue(/5\.?000/);
});
