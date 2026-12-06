import { expect, test } from "vitest";
import { despensaTrasCompra, lineas, lineasPorSuper, textoLista } from "../../src/app/datos/lista";
import { ESTADO_INICIAL, type EstadoApp } from "../../src/app/datos/estado";
import type { Compra, Oferta } from "../../src/core";
import { catalogo } from "../fixtures/catalogo";

const cat = { ...catalogo, productos: [...catalogo.productos, { id: "p-aceite", cadena: "aldi" as const, ingrediente: "aceite_oliva", nombre: "Aceite virgen extra", cantidad: 1500 }, { id: "p-leche", cadena: "aldi" as const, ingrediente: "leche", nombre: "Leche entera 1 l", cantidad: 1000 }, { id: "p-sal", cadena: "aldi" as const, ingrediente: "sal", nombre: "Sal fina 1 kg", cantidad: 1000 }] };
const of = (producto: string, cantidad: number, euros: number, fuente: Oferta["fuente"], extra: Partial<Oferta> = {}): Oferta =>
  ({ producto, cadena: "aldi", cantidad, euros, fuente, fecha: "2026-12-01", antiguo: false, ...extra });
const compra: Compra[] = [
  { ingrediente: "lentejas", necesidad: 700, envases: [{ oferta: of("aldi-lentejas-1000", 1000, 1.5, "usuario"), unidades: 1 }], euros: 1.5, sobrante: 300, sinPrecio: false },
  { ingrediente: "aceite_oliva", necesidad: 1200, envases: [{ oferta: of("p-aceite", 1500, 9, "lector", { fecha: "2026-11-28" }), unidades: 1 }], euros: 9, sobrante: 300.4, sinPrecio: false },
  { ingrediente: "huevo", necesidad: 8, envases: [{ oferta: of("no-existe", 6, 1.2, "estimado"), unidades: 2 }], euros: 2.4, sobrante: 4, sinPrecio: false },
  { ingrediente: "tomate", necesidad: 400, envases: [{ oferta: of("aldi-tomate-500", 500, 1, "orientativo", { antiguo: true }), unidades: 1 }], euros: 1, sobrante: 100, sinPrecio: false },
  { ingrediente: "pasta", necesidad: 250, envases: [], euros: null, sobrante: 0, sinPrecio: true },
];

test("lineas agrupa por sección alfabética y redacta cada fuente", () => {
  const s = lineas(compra, cat);
  expect(s.map((x) => x.seccion)).toEqual(["despensa", "frutas y verduras", "lácteos y huevos", "legumbres, arroz y pasta"]);
  const todas = Object.fromEntries(s.flatMap((x) => x.items).map((i) => [i.id, i]));
  expect(todas["lentejas:0"]).toEqual({ id: "lentejas:0", texto: "Lentejas 1 kg × 1", detalle: "usas 700 g · precio tuyo", euros: 1.5 });
  expect(todas["aceite_oliva:0"]).toMatchObject({ texto: "Aceite virgen extra 1,5 l × 1", detalle: "usas 1,2 l · leído el 28/11", euros: 9 });
  expect(todas["huevo:0"]).toMatchObject({ texto: "Huevo 6 ud × 2", detalle: "usas 8 ud · estimado", euros: 2.4 });
  expect(todas["tomate:0"]).toMatchObject({ detalle: "usas 400 g · orientativo (de hace más de 3 semanas)" });
  expect(todas["pasta:0"]).toEqual({ id: "pasta:0", texto: "Pasta 250 g", detalle: "sin precio", euros: null });
});

test("quita del nombre del producto su cantidad con g, ml, ud, kg o l", () => {
  const c = (ingrediente: string, producto: string, cantidad: number): Compra => ({ ingrediente, necesidad: 1, envases: [{ oferta: of(producto, cantidad, 1, "usuario"), unidades: 1 }], euros: 1, sobrante: 0, sinPrecio: false });
  const textos = lineas([c("leche", "p-leche", 1000), c("sal", "p-sal", 1000), c("huevo", "aldi-huevo-12", 12)], cat).flatMap((x) => x.items.map((i) => i.texto));
  expect(textos.sort()).toEqual(["Huevo 12 ud × 1", "Leche entera 1 l × 1", "Sal fina 1 kg × 1"]);
});

test("textoLista exacto con dos secciones", () => {
  const dos = [compra[2]!, compra[4]!];
  expect(textoLista(dos, cat)).toBe("Lista de la compra\n\nLácteos y huevos\n- Huevo 6 ud × 2\n\nLegumbres, arroz y pasta\n- Pasta 250 g");
});

const estado = (comprada = false): EstadoApp => ({
  ...structuredClone(ESTADO_INICIAL), despensa: { lentejas: 50 },
  semana: { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: { ok: true, comidas: [], compra, euros: 13.9, costeIncompleto: true, avisos: [] }, fijadas: {}, fuera: [], tachados: [], comprada },
});

test("despensaTrasCompra suma el sobrante redondeado y dos veces es una", () => {
  const una = despensaTrasCompra(estado(), cat);
  expect(una.despensa).toEqual({ lentejas: 350, aceite_oliva: 300, huevo: 4, tomate: 100 });
  expect(una.semana!.comprada).toBe(true);
  expect(despensaTrasCompra(una, cat)).toBe(una);
});

// Una semana con las comidas dadas (una persona, ración 1), la compra dada y la despensa dada.
const conComidas = (recetas: string[], despensa: Record<string, number>, lineasCompra: Compra[] = []): EstadoApp => ({
  ...estado(), despensa,
  semana: { ...estado().semana!, resultado: { ok: true, compra: lineasCompra, euros: 0, costeIncompleto: false, avisos: [], comidas: recetas.map((receta, dia) => ({ dia, franja: "desayuno" as const, receta, comensales: [{ persona: "ana", variante: "base", racion: 1 }] })) } },
});

test("despensaTrasCompra descuenta lo que gasta la semana de lo que ya había en la despensa", () => {
  const una = despensaTrasCompra(conComidas(["yogur_miel", "yogur_miel"], { yogur: 700, lentejas: 50 }), cat);
  expect(una.despensa).toEqual({ yogur: 450, lentejas: 50 }); // 2 × 125 g; la miel no estaba en la despensa y no se crea
  expect(despensaTrasCompra(una, cat)).toBe(una);
});

test("despensaTrasCompra: lo gastado más allá de la despensa se compra y solo queda el sobrante; lo que llega a 0 se quita", () => {
  const sobra = [{ ingrediente: "yogur", necesidad: 100, envases: [], euros: null, sobrante: 299.6, sinPrecio: false }];
  expect(despensaTrasCompra(conComidas(["yogur_miel"], { yogur: 25 }, sobra), cat).despensa).toEqual({ yogur: 300 });
  expect(despensaTrasCompra(conComidas(["yogur_miel"], { yogur: 125, miel: 3 }), cat).despensa).toEqual({});
});

test("despensaTrasCompra: un básico con despensa 0 explícito se descuenta y sigue en 0; los demás básicos no se tocan", () => {
  const e = despensaTrasCompra(conComidas(["tostada_tomate"], { sal: 0, aceite_oliva: 500 }), cat);
  expect(e.despensa).toEqual({ sal: 0, aceite_oliva: 500 });
  const sobraSal = [{ ingrediente: "sal", necesidad: 1, envases: [], euros: null, sobrante: 999, sinPrecio: false }];
  expect(despensaTrasCompra(conComidas(["tostada_tomate"], { sal: 0 }, sobraSal), cat).despensa).toEqual({ sal: 999 });
});

test("despensaTrasCompra: agotar un ingrediente marcado «caduca pronto» lo quita de caducaPronto", () => {
  const e = { ...conComidas(["yogur_miel"], { yogur: 125, lentejas: 50 }), caducaPronto: ["yogur", "lentejas"] };
  const una = despensaTrasCompra(e, cat);
  expect(una.despensa).toEqual({ lentejas: 50 });
  expect(una.caducaPronto).toEqual(["lentejas"]);
});

const deCadena = (c: Compra, cadena: Oferta["cadena"]): Compra => ({ ...c, envases: c.envases.map((e) => ({ ...e, oferta: { ...e.oferta, cadena } })) });
const mixta: Compra[] = [deCadena(compra[0]!, "aldi"), deCadena(compra[2]!, "carrefour"), compra[4]!];

test("lineasPorSuper agrupa por cadena en el orden dado, luego por sección, y deja lo sin precio al final", () => {
  const g = lineasPorSuper(mixta, cat, ["carrefour", "aldi"]);
  expect(g.map((x) => x.cadena)).toEqual(["carrefour", "aldi", null]);
  expect(g[0]!.secciones.map((s) => [s.seccion, s.items.map((i) => i.id)])).toEqual([["lácteos y huevos", ["huevo:0"]]]);
  expect(g[1]!.secciones[0]!.items[0]!.id).toBe("lentejas:0");
  expect(g[2]!.secciones[0]!.items[0]!.id).toBe("pasta:0");
});

test("textoLista por súper antepone 'En <súper>' a cada grupo; sin súper queda igual", () => {
  expect(textoLista(mixta, cat, ["aldi", "carrefour"])).toBe(
    "Lista de la compra\n\nEn Aldi\n\nLegumbres, arroz y pasta\n- Lentejas 1 kg × 1\n\nEn Carrefour\n\nLácteos y huevos\n- Huevo 6 ud × 2\n\nSin precio\n\nLegumbres, arroz y pasta\n- Pasta 250 g",
  );
  expect(textoLista([compra[2]!, compra[4]!], cat)).toBe("Lista de la compra\n\nLácteos y huevos\n- Huevo 6 ud × 2\n\nLegumbres, arroz y pasta\n- Pasta 250 g");
});
