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
