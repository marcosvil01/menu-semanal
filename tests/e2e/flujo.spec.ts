import { crearSemana, expect, frasesContiene, hacerAsistente, test } from "./base";

const LECHE = /Contiene:.*leche/i;

// Control positivo: sin alergia, el mismo recorrido tiene que encontrar leche; así la prueba con alergia no pasa "sin mirar nada".
test("sin alergia, la semana o alguna receta sí contiene leche (control de la prueba siguiente)", async ({ page }) => {
  await hacerAsistente(page, "Ana", null);
  await crearSemana(page);
  const frases = await frasesContiene(page);
  expect(frases.some((f) => LECHE.test(f)), `ninguna frase con leche entre: ${frases.join(" | ")}`).toBe(true);
});

test("asistente con alergia a la leche, semana sin leche, compra y despensa", async ({ page }) => {
  await hacerAsistente(page, "Ana", "Leche");
  await crearSemana(page);

  // Ninguna comida ni receta abierta dice que contiene leche, y sí se ven otros "Contiene:" (se ha mirado de verdad).
  const frases = await frasesContiene(page);
  expect(frases.length, "se esperaba ver algún «Contiene:» en las recetas").toBeGreaterThan(0);
  expect(frases.filter((f) => LECHE.test(f))).toEqual([]);
  await expect(page.getByText(LECHE)).toHaveCount(0);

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
