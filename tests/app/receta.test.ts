import { expect, test } from "vitest";
import { vistaReceta } from "../../src/app/datos/receta";
import type { ComidaPlan, Persona } from "../../src/core";
import { catalogo } from "../fixtures/catalogo";

const persona = (id: string, nombre: string, racion: number): Persona => ({ id, nombre, edad: 30, racion, alergias: [], evitar: [], dietas: [], noMeGusta: [] });
const ana = persona("ana", "Ana", 1), leo = persona("leo", "Leo", 0.5);
const comida = (receta: string, comensales: ComidaPlan["comensales"]): ComidaPlan => ({ dia: 0, franja: "comida", receta, comensales });

test("escala las cantidades a la suma de raciones: 80 g/ración × 1,5 = 120 g", () => {
  const v = vistaReceta(comida("garbanzos_espinacas", [
    { persona: "ana", variante: "base", racion: 1 }, { persona: "leo", variante: "base", racion: 0.5 },
  ]), catalogo, [ana, leo])!;
  expect(v.raciones).toBe(1.5);
  expect(v.receta.id).toBe("garbanzos_espinacas");
  expect(v.ingredientes[0]).toEqual({ texto: "Garbanzos", cantidad: "120 g" });
  expect(v.ingredientes.find((i) => i.texto === "Espinacas")!.cantidad).toBe("225 g");
  expect(v.variantes).toEqual([]);
});

test("los ingredientes opcionales llevan (opcional)", () => {
  const v = vistaReceta(comida("macarrones_tomate", [{ persona: "ana", variante: "base", racion: 1 }]), catalogo, [ana])!;
  expect(v.ingredientes.find((i) => i.texto.startsWith("Queso"))).toEqual({ texto: "Queso tierno (opcional)", cantidad: "20 g" });
});

test("la variante de una persona produce su frase", () => {
  const v = vistaReceta(comida("macarrones_tomate", [
    { persona: "ana", variante: "base", racion: 1 }, { persona: "leo", variante: "sin_gluten", racion: 0.5 },
  ]), catalogo, [ana, leo])!;
  expect(v.variantes).toEqual([{ persona: "Leo", cambios: ["Para Leo: pasta sin gluten en lugar de pasta"] }]);
});

test("una variante que la receta no tiene no genera frases", () => {
  const v = vistaReceta(comida("macarrones_tomate", [{ persona: "ana", variante: "no_existe", racion: 1 }]), catalogo, [ana])!;
  expect(v.variantes).toEqual([]);
});

test("receta que no está en el catálogo: null", () => {
  expect(vistaReceta(comida("no_existe", [{ persona: "ana", variante: "base", racion: 1 }]), catalogo, [ana])).toBeNull();
});

import { tandaDe } from "../../src/app/datos/receta";

const origen: ComidaPlan = { dia: 0, franja: "comida", receta: "lentejas_verduras", comensales: [{ persona: "ana", variante: "base", racion: 1.5 }, { persona: "leo", variante: "base", racion: 1 }] };
const sobras: ComidaPlan = { dia: 2, franja: "cena", receta: "lentejas_verduras", comensales: [{ persona: "ana", variante: "base", racion: 0.75 }, { persona: "leo", variante: "base", racion: 0.5 }], sobrasDe: { dia: 0, franja: "comida" } };
const suelta: ComidaPlan = { dia: 1, franja: "comida", receta: "merluza_horno", comensales: [{ persona: "ana", variante: "base", racion: 1 }] };

test("Arreglo 3: una comida de sobras dice de qué día son y que no hay que cocinar", () => {
  expect(tandaDe(sobras, [origen, suelta, sobras])).toEqual({ sobras: true, texto: "Son las sobras del lunes: no hay que cocinar." });
});

test("Arreglo 3: la comida que cocina la tanda dice cuántas raciones cocinar y cuántas son para el otro día", () => {
  expect(tandaDe(origen, [origen, suelta, sobras])).toEqual({ sobras: false, texto: "Cocina 2,5 raciones: 1,25 son para el miércoles." });
});

test("Arreglo 3: una comida suelta no es de tanda; si falta el origen, las sobras siguen sin cocinarse", () => {
  expect(tandaDe(suelta, [origen, suelta, sobras])).toBeNull();
  expect(tandaDe(sobras, [sobras])).toEqual({ sobras: true, texto: "Son las sobras del lunes: no hay que cocinar." });
});
