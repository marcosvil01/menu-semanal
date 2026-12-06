// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test } from "vitest";
import { ESTADO_INICIAL, type EstadoApp } from "../../src/app/datos/estado";
import { BloquePrecios } from "../../src/app/ui/BloquePrecios";
import type { Compra, Oferta } from "../../src/core";
import { catalogo } from "../fixtures/catalogo";

afterEach(cleanup);

const oferta = (fuente: Oferta["fuente"]): Oferta => ({ producto: "aldi-lentejas-1000", cadena: "aldi", cantidad: 1000, euros: 1.5, fuente, fecha: "2026-12-01", antiguo: false });
const conPrecio = (fuente: Oferta["fuente"] = "usuario"): Compra => ({ ingrediente: "lentejas", necesidad: 700, envases: [{ oferta: oferta(fuente), unidades: 1 }], euros: 1.5, sobrante: 300, sinPrecio: false });
const sinPrecio = (ingrediente: string): Compra => ({ ingrediente, necesidad: 400, envases: [], euros: null, sobrante: 0, sinPrecio: true });
const estado = (compra: Compra[], euros = 31.1): EstadoApp => ({
  ...structuredClone(ESTADO_INICIAL), asistenteHecho: true,
  semana: { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: { ok: true, comidas: [], compra, euros, costeIncompleto: false, avisos: [] }, fijadas: {}, fuera: [], tachados: [], comprada: false },
});
const pintar = (e: EstadoApp, etiqueta: "Compra" | "Total" = "Total", conPresupuesto = false) => render(<BloquePrecios estado={e} cat={catalogo} etiqueta={etiqueta} conPresupuesto={conPresupuesto} />);

test("con precios reales: solo el total, sin etiqueta orientativa ni listas", () => {
  pintar(estado([conPrecio()]));
  expect(screen.getByText("Total: 31,10 €")).toBeTruthy();
  expect(screen.queryByText(/orientativ/)).toBeNull();
  expect(screen.queryByText(/faltan precios/)).toBeNull();
  expect(document.querySelector("details")).toBeNull();
});

test("con precios orientativos: el total lo dice y el aviso sale una sola vez", () => {
  pintar(estado([conPrecio("orientativo")]), "Compra");
  expect(screen.getByText("Compra: 31,10 € (orientativo)")).toBeTruthy();
  expect(screen.getAllByText(/Precios orientativos/)).toHaveLength(1);
});

test("con presupuesto, el total lo enseña: «Compra: 31,10 € de 60 €»", () => {
  const e = estado([conPrecio()]);
  e.ajustes.presupuesto = 60;
  pintar(e, "Compra", true);
  expect(screen.getByText("Compra: 31,10 € de 60 €")).toBeTruthy();
});

test("algún precio y algún ingrediente sin precio: coste incompleto y lista plegada", async () => {
  pintar(estado([conPrecio(), sinPrecio("pollo"), sinPrecio("calabacin")]));
  expect(screen.getByText("Coste incompleto: faltan precios de algunos ingredientes.")).toBeTruthy();
  const d = document.querySelector("details")!;
  expect(d.open).toBe(false);
  expect(within(d).getByText("2 ingredientes sin precio")).toBeTruthy();
  await userEvent.setup().click(within(d).getByText("2 ingredientes sin precio"));
  expect(d.open).toBe(true);
  expect(within(d).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Pollo", "Calabacín"]);
});

test("un solo ingrediente sin precio va en singular", () => {
  pintar(estado([conPrecio(), sinPrecio("pollo")]));
  expect(screen.getByText("1 ingrediente sin precio")).toBeTruthy();
});

test("ningún precio: «Sin precios todavía», sin 0,00 €, sin «coste incompleto» y con la lista", () => {
  pintar(estado([sinPrecio("pollo")], 0), "Compra", true);
  expect(screen.getByText("Sin precios todavía")).toBeTruthy();
  expect(screen.queryByText(/0,00/)).toBeNull();
  expect(screen.queryByText(/faltan precios/)).toBeNull();
  expect(screen.queryByText(/Sin precios: el total/)).toBeNull();
  expect(screen.getByText("1 ingrediente sin precio")).toBeTruthy();
  expect(screen.getAllByText(/Precios orientativos/)).toHaveLength(1);
});

test("sin semana no pinta nada", () => {
  const { container } = pintar({ ...estado([]), semana: null });
  expect(container.textContent).toBe("");
});
