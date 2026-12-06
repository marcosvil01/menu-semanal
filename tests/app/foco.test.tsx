// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test } from "vitest";
import { App } from "../../src/app/App";
import type { Almacen } from "../../src/app/datos/almacen";
import { ESTADO_INICIAL, type EstadoApp } from "../../src/app/datos/estado";
import type { Motor } from "../../src/app/motor/motor";
import { catalogo } from "../fixtures/catalogo";

const motor: Motor = { generar: async () => ({ ok: false, motivo: "error", detalle: "x" }), comparar: async () => [], cerrar() {} };
const ana = { id: "ana", nombre: "Ana", edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] };
const comensales = [{ persona: "ana", variante: "base", racion: 1 }];
const semana: NonNullable<EstadoApp["semana"]> = {
  creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], fijadas: {}, fuera: [], tachados: [], comprada: false,
  resultado: {
    ok: true, compra: [], euros: 10, costeIncompleto: false, avisos: [],
    comidas: [{ dia: 0, franja: "comida", receta: "lentejas_verduras", comensales }, { dia: 1, franja: "comida", receta: "merluza_horno", comensales }],
  },
};
const hecho = (): EstadoApp => ({ ...structuredClone(ESTADO_INICIAL), asistenteHecho: true, personas: [ana], semana });

function preparar() {
  const almacen: Almacen = { leer: async () => hecho(), escribir: async () => {}, borrar: async () => {} };
  render(<App motor={motor} almacen={almacen} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
  return userEvent.setup();
}

beforeEach(() => { location.hash = ""; });
afterEach(() => { cleanup(); location.hash = ""; });

test.each([
  ["#mas/despensa", "Despensa"], ["#mas/precios", "Precios"], ["#mas/datos", "Tus datos"],
  ["#receta/0-comida", "Lentejas con verduras"], ["#receta/5-cena", "Receta"],
])("al abrir %s el foco va a su título y este es enfocable sin estar en el tabulador", async (hash, titulo) => {
  location.hash = hash;
  preparar();
  const h1 = await screen.findByRole("heading", { level: 1, name: titulo });
  expect(h1.getAttribute("tabindex")).toBe("-1");
  // findBy resuelve en cuanto el h1 está en el DOM; el useEffect que lo enfoca es pasivo y puede ejecutarse un instante después.
  await waitFor(() => expect(document.activeElement).toBe(h1));
});

test("al volver a Semana desde una receta el foco vuelve al enlace de ese plato", async () => {
  const u = preparar();
  await u.click(await screen.findByRole("link", { name: "Merluza al horno con patatas" }));
  await screen.findByRole("heading", { level: 1, name: "Merluza al horno con patatas" });
  await u.click(screen.getByRole("button", { name: "Volver a la semana" }));
  expect(location.hash).toBe("#semana");
  expect(document.activeElement).toBe(await screen.findByRole("link", { name: "Merluza al horno con patatas" }));
});

test("si el plato ya no está en Semana, el foco va al título de Semana", async () => {
  location.hash = "#receta/5-cena";
  const u = preparar();
  await screen.findByText("No encontramos esa comida.");
  await u.click(screen.getByRole("button", { name: "Volver a la semana" }));
  const h1 = await screen.findByRole("heading", { level: 1, name: "Semana" });
  expect(h1.getAttribute("tabindex")).toBe("-1");
  expect(document.activeElement).toBe(h1);
});

test("con el botón Atrás del navegador también vuelve el foco al plato", async () => {
  const u = preparar();
  await u.click(await screen.findByRole("link", { name: "Lentejas con verduras" }));
  await screen.findByRole("heading", { level: 1, name: "Lentejas con verduras" });
  location.hash = "#semana";
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  const enlace = await screen.findByRole("link", { name: "Lentejas con verduras" });
  await waitFor(() => expect(document.activeElement).toBe(enlace));
});

test("ir a otra pestaña desde una receta no roba el foco al botón pulsado", async () => {
  const u = preparar();
  await u.click(await screen.findByRole("link", { name: "Lentejas con verduras" }));
  await screen.findByRole("heading", { level: 1, name: "Lentejas con verduras" });
  await u.click(screen.getByRole("button", { name: "Compra" }));
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Compra" }));
});

test.each([["Despensa", "Despensa"], ["Precios", "Precios"], ["Tus datos", "Tus datos"]])(
  "al volver de %s a Más el foco vuelve a su enlace",
  async (enlace, titulo) => {
    const u = preparar();
    await u.click(await screen.findByRole("button", { name: "Más" }));
    await u.click(await screen.findByRole("link", { name: enlace }));
    await screen.findByRole("heading", { level: 1, name: titulo });
    await u.click(screen.getByRole("button", { name: "Volver" }));
    expect(location.hash).toBe("#mas");
    expect(document.activeElement).toBe(await screen.findByRole("link", { name: enlace }));
  },
);

test("al salir de una subpantalla de Más hacia otra pestaña no se roba el foco", async () => {
  const u = preparar();
  await u.click(await screen.findByRole("button", { name: "Más" }));
  await u.click(await screen.findByRole("link", { name: "Despensa" }));
  await screen.findByRole("heading", { level: 1, name: "Despensa" });
  await u.click(screen.getByRole("button", { name: "Compra" }));
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Compra" }));
});
