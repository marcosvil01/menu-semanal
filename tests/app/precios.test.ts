import { expect, test } from "vitest";
import { crearArchivoPrecios } from "../../src/core";
import { ESTADO_INICIAL, type EstadoApp } from "../../src/app/datos/estado";
import { guardarPrecioUsuario, importarPreciosPersonales, leerEnvase, leerEuros, quitarPrecioUsuario, textoPrecio } from "../../src/app/datos/precios";
import { catalogo } from "../fixtures/catalogo";

const estado = (extra: Partial<EstadoApp> = {}): EstadoApp => ({ ...structuredClone(ESTADO_INICIAL), ...extra });

test("leerEuros acepta coma, punto y enteros", () => {
  expect(leerEuros("1,35")).toBe(1.35);
  expect(leerEuros("1.35")).toBe(1.35);
  expect(leerEuros("2")).toBe(2);
  expect(leerEuros(" 0,5 ")).toBe(0.5);
  expect(leerEuros("1.50")).toBe(1.5);
});

test("leerEuros rechaza vacío, negativo, texto, cero, más de 2 decimales y 1000 o más", () => {
  for (const malo of ["", "  ", "-1", "abc", "1,2,3", "1,355", "0", "0,00", "1000", "1.000", "1e2", "NaN", "Infinity"]) expect(leerEuros(malo), malo).toBeNull();
});

test("leerEnvase: entero en ud, decimal con coma o punto en g y ml, siempre mayor que 0", () => {
  expect(leerEnvase("12", "ud")).toEqual({ n: 12 });
  expect(leerEnvase("2,5", "ud")).toHaveProperty("error");
  expect(leerEnvase("0,5", "g")).toEqual({ n: 0.5 });
  expect(leerEnvase("500.5", "ml")).toEqual({ n: 500.5 });
  for (const malo of ["", "0", "-3", "abc", "1e3"]) expect(leerEnvase(malo, "g"), malo).toHaveProperty("error");
  expect(leerEnvase("1.000", "g")).toEqual({ n: 1000 }); // punto de miles
  expect(leerEnvase("1.5", "ud")).toEqual({ error: "Escribe un número entero mayor que 0." });
  expect(leerEnvase("9".repeat(400), "g")).toEqual({ error: "Ese número es demasiado grande." });
});

test("guardarPrecioUsuario sustituye el de la misma cadena e ingrediente y respeta los demás", () => {
  const a = { cadena: "aldi" as const, ingrediente: "lentejas", euros: 1.5, cantidad: 500, fecha: "2026-12-01" };
  const b = { cadena: "carrefour" as const, ingrediente: "lentejas", euros: 2, cantidad: 500, fecha: "2026-12-01" };
  const c = { cadena: "aldi" as const, ingrediente: "garbanzos", euros: 1, cantidad: 500, fecha: "2026-12-01" };
  const nuevo = { ...a, euros: 1.35, cantidad: 1000, fecha: "2026-12-06" };
  const e = estado({ preciosUsuario: [a, b, c] });
  const r = guardarPrecioUsuario(e, nuevo);
  expect(r.preciosUsuario).toHaveLength(3);
  expect(r.preciosUsuario).toContainEqual(nuevo);
  expect(r.preciosUsuario).not.toContainEqual(a);
  expect(e.preciosUsuario).toHaveLength(3); // no muta
  expect(quitarPrecioUsuario(r, "aldi", "lentejas").preciosUsuario).toEqual([b, c]);
});

test("importarPreciosPersonales lee un archivo válido y da la fecha más reciente", () => {
  const archivo = crearArchivoPrecios([
    { producto: "aldi-lentejas-500", euros: 1.7, fecha: "2026-12-01" },
    { producto: "carrefour-lentejas-500", euros: 2, fecha: "2026-12-05" },
  ], "2026-12-05");
  const r = importarPreciosPersonales(JSON.stringify(archivo), catalogo, "2026-12-06");
  expect(r.errores).toEqual([]);
  expect(r.precios).toHaveLength(2);
  expect(r.fecha).toBe("2026-12-05");
});

test("importarPreciosPersonales: JSON roto, otro formato o sin precios no dejan precios", () => {
  expect(importarPreciosPersonales("{no es json", catalogo, "2026-12-06")).toEqual({ precios: [], errores: ["No se ha podido leer el archivo."], fecha: null });
  const otro = importarPreciosPersonales(JSON.stringify({ formato: "otra-cosa", version: 1, precios: [] }), catalogo, "2026-12-06");
  expect(otro.precios).toEqual([]);
  expect(otro.errores[0]).toMatch(/no es de precios/);
  const vacio = importarPreciosPersonales(JSON.stringify(crearArchivoPrecios([], "2026-12-05")), catalogo, "2026-12-06");
  expect(vacio).toEqual({ precios: [], errores: ["El archivo no tiene precios."], fecha: null });
});

test("importarPreciosPersonales descarta las entradas malas pero conserva las buenas", () => {
  const texto = JSON.stringify({ formato: "menu-semanal/precios", version: 1, generado: "2026-12-05", precios: [
    { producto: "aldi-lentejas-500", euros: 1.7, fecha: "2026-12-05" }, { producto: "no-existe", euros: 1, fecha: "2026-12-05" },
  ] });
  const r = importarPreciosPersonales(texto, catalogo, "2026-12-06");
  expect(r.precios).toHaveLength(1);
  expect(r.errores).toHaveLength(1);
});

test("textoPrecio elige la oferta más barata por unidad y dice su fuente", () => {
  const o = (cantidad: number, euros: number, extra = {}) => ({ producto: `p${cantidad}`, cadena: "aldi" as const, cantidad, euros, fuente: "lector" as const, fecha: "2026-12-05", antiguo: false, ...extra });
  expect(textoPrecio([o(500, 2), o(1000, 3.5)], "g").texto).toBe("3,50 € / 1 kg · leído el 05/12");
  expect(textoPrecio([o(500, 2, { antiguo: true })], "g").texto).toBe("2,00 € / 500 g · leído el 05/12 (antiguo)");
  expect(textoPrecio([o(6, 2, { fuente: "usuario" })], "ud").texto).toBe("2,00 € / 6 ud · precio tuyo");
  expect(textoPrecio([o(250, 6.5, { fuente: "orientativo" })], "g").texto).toBe("6,50 € / 250 g · orientativo");
  expect(textoPrecio([o(250, 6.5, { fuente: "estimado" })], "g").texto).toBe("6,50 € / 250 g · estimado");
  expect(textoPrecio([], "g")).toEqual({ texto: "sin precio", oferta: null });
});

test("Arreglo 7: la fecha más reciente ignora las que no son fechas reales o son posteriores a hoy", () => {
  const archivo = crearArchivoPrecios([
    { producto: "aldi-lentejas-500", euros: 1.7, fecha: "2026-12-01" },
    { producto: "carrefour-lentejas-500", euros: 2, fecha: "2026-99-99" },
    { producto: "aldi-garbanzos-500", euros: 2, fecha: "2999-01-01" },
    { producto: "carrefour-garbanzos-500", euros: 2, fecha: "2026-02-30" },
  ], "2026-12-05");
  const r = importarPreciosPersonales(JSON.stringify(archivo), catalogo, "2026-12-06");
  expect(r.fecha).toBe("2026-12-01");
  expect(r.precios.length).toBeGreaterThan(0);
  expect(importarPreciosPersonales(JSON.stringify(archivo), catalogo, "2026-12-01").fecha).toBe("2026-12-01"); // hoy cuenta
});

test("fechas imposibles o posteriores a hoy: se descartan una a una y se avisa", () => {
  const archivo = crearArchivoPrecios([
    { producto: "aldi-lentejas-500", euros: 1.7, fecha: "2026-12-01" },
    { producto: "carrefour-lentejas-500", euros: 2, fecha: "2026-02-30" },
    { producto: "aldi-garbanzos-500", euros: 2, fecha: "2999-01-01" },
  ], "2026-12-05");
  const r = importarPreciosPersonales(JSON.stringify(archivo), catalogo, "2026-12-06");
  expect(r.precios.map((p) => p.producto)).toEqual(["aldi-lentejas-500"]);
  expect(r.errores).toEqual(["Se han descartado 2 precios con fecha no válida."]);
  expect(r.fecha).toBe("2026-12-01");
});

test("si ninguna fecha vale, no se importa nada y se dice", () => {
  const archivo = crearArchivoPrecios([{ producto: "aldi-lentejas-500", euros: 1.7, fecha: "2026-99-99" }], "2026-12-05");
  const r = importarPreciosPersonales(JSON.stringify(archivo), catalogo, "2026-12-06");
  expect(r).toEqual({ precios: [], errores: ["Se ha descartado 1 precio con fecha no válida."], fecha: null });
});
