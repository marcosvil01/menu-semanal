// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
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
const hecho = (extra: Partial<EstadoApp> = {}): EstadoApp => ({ ...structuredClone(ESTADO_INICIAL), asistenteHecho: true, personas: [ana], ...extra });

function preparar(datos: unknown, cat = catalogo) {
  const almacen: Almacen = { leer: async () => datos, escribir: async () => {}, borrar: async () => {} };
  render(<App motor={motor} almacen={almacen} cargarCatalogo={async () => cat} hoy="2026-12-06" />);
  return userEvent.setup();
}
const ponerWakeLock = (valor: unknown) => Object.defineProperty(navigator, "wakeLock", { configurable: true, value: valor });

beforeEach(() => { location.hash = ""; });
afterEach(() => { cleanup(); delete (navigator as { wakeLock?: unknown }).wakeLock; });

test("desde Semana, pulsar el plato abre su receta con los pasos", async () => {
  const u = preparar(hecho({ semana }));
  await u.click(await screen.findByRole("link", { name: "Lentejas con verduras" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Lentejas con verduras" })).toBeTruthy();
  expect(location.hash).toBe("#receta/0-comida");
  expect(screen.getByText("1 ración")).toBeTruthy();
  expect(screen.getByText("45 min")).toBeTruthy();
  expect(screen.getByText("Revisa siempre la etiqueta.")).toBeTruthy();
  expect(screen.getByText("Lentejas")).toBeTruthy();
  expect(screen.getByText("200 g")).toBeTruthy();
  const pasos = screen.getAllByRole("listitem").filter((li) => li.closest("ol"));
  expect(pasos.map((p) => p.textContent)).toEqual(["Sofreír la cebolla, el ajo y la zanahoria.", "Añadir el tomate, las lentejas y agua; cocer 30 minutos.", "Rectificar de sal."]);
  expect(screen.getByRole("button", { name: "Semana" }).getAttribute("aria-current")).toBe("page");
  expect(screen.queryByText(/Coste por ración|Sin precio completo/)).toBeNull(); // sin precios reales no se muestra nada
});

test("Volver a la semana vuelve a #semana", async () => {
  location.hash = "#receta/1-comida";
  const u = preparar(hecho({ semana }));
  await screen.findByRole("heading", { level: 1, name: "Merluza al horno con patatas" });
  await u.click(screen.getByRole("button", { name: "Volver a la semana" }));
  expect(location.hash).toBe("#semana");
  expect(await screen.findByRole("link", { name: "Merluza al horno con patatas" })).toBeTruthy();
});

test("sin semana o con una comida que no existe: aviso y Volver a la semana", async () => {
  location.hash = "#receta/5-cena";
  const u = preparar(hecho({ semana }));
  expect(await screen.findByText("No encontramos esa comida.")).toBeTruthy();
  expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Semana" }).getAttribute("aria-current")).toBe("page");
  await u.click(screen.getByRole("button", { name: "Volver a la semana" }));
  expect(location.hash).toBe("#semana");
  cleanup();
  location.hash = "#receta/0-comida";
  preparar(hecho());
  expect(await screen.findByText("No encontramos esa comida.")).toBeTruthy();
});

const precio = (ingrediente: string) => ({ cadena: "aldi" as const, ingrediente, euros: 1, cantidad: 1000, fecha: "2026-12-01" });

test("con precios de todos los ingredientes se muestra el coste por ración", async () => {
  location.hash = "#receta/0-comida";
  const todos = ["lentejas", "zanahoria", "cebolla", "ajo", "tomate", "aceite_oliva", "sal"].map(precio);
  preparar(hecho({ semana, preciosUsuario: todos }));
  expect(await screen.findByText("Coste por ración: 0,37 €")).toBeTruthy();
});

test("sin precios reales pero con precio orientativo completo, el coste lleva la etiqueta «orientativo»", async () => {
  location.hash = "#receta/0-comida";
  const todos = ["lentejas", "zanahoria", "cebolla", "ajo", "tomate", "aceite_oliva", "sal"];
  const cat = { ...catalogo, ingredientes: catalogo.ingredientes.map((i) => (todos.includes(i.id) ? { ...i, precioOrientativo: { euros: 1, cantidad: 1000, fecha: "2026-12-01" } } : i)) };
  preparar(hecho({ semana }), cat);
  expect(await screen.findByText("Coste por ración: 0,37 € (orientativo)")).toBeTruthy();
});

test("con precios solo de algunos ingredientes no se inventa el coste: Sin precio completo", async () => {
  location.hash = "#receta/0-comida";
  preparar(hecho({ semana, preciosUsuario: [precio("lentejas")] }));
  expect(await screen.findByText("Sin precio completo")).toBeTruthy();
  expect(screen.queryByText(/Coste por ración/)).toBeNull();
});

test("modo cocina: pide la pantalla encendida, la suelta al pulsar otra vez y al salir", async () => {
  const release = vi.fn(async () => {});
  const request = vi.fn(async (_: "screen") => ({ release, addEventListener: () => {}, removeEventListener: () => {} }));
  ponerWakeLock({ request });
  location.hash = "#receta/0-comida";
  const u = preparar(hecho({ semana }));
  await u.click(await screen.findByRole("button", { name: "Mantener la pantalla encendida" }));
  expect(request).toHaveBeenCalledWith("screen");
  await u.click(await screen.findByRole("button", { name: "Apagar pantalla encendida" }));
  expect(release).toHaveBeenCalledTimes(1);
  await u.click(await screen.findByRole("button", { name: "Mantener la pantalla encendida" }));
  expect(request).toHaveBeenCalledTimes(2);
  await u.click(await screen.findByRole("button", { name: "Volver a la semana" }));
  await waitFor(() => expect(release).toHaveBeenCalledTimes(2));
});

test("si el navegador rechaza la petición, avisa y el botón sigue disponible", async () => {
  ponerWakeLock({ request: vi.fn(async () => { throw new Error("denegado"); }) });
  location.hash = "#receta/0-comida";
  const u = preparar(hecho({ semana }));
  await u.click(await screen.findByRole("button", { name: "Mantener la pantalla encendida" }));
  expect(await screen.findByText("No se ha podido mantener la pantalla encendida.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Mantener la pantalla encendida" })).toBeTruthy();
});

test("sin navigator.wakeLock no hay botón", async () => {
  location.hash = "#receta/0-comida";
  preparar(hecho({ semana }));
  await screen.findByRole("heading", { level: 1, name: "Lentejas con verduras" });
  expect(screen.queryByRole("button", { name: /pantalla/ })).toBeNull();
});

const tanda: NonNullable<EstadoApp["semana"]> = {
  ...semana,
  resultado: {
    ...semana.resultado,
    comidas: [
      { dia: 0, franja: "comida", receta: "lentejas_verduras", comensales: [{ persona: "ana", variante: "base", racion: 2 }] },
      { dia: 2, franja: "cena", receta: "lentejas_verduras", comensales, sobrasDe: { dia: 0, franja: "comida" } },
    ],
  },
};
const costes = ["lentejas", "zanahoria", "cebolla", "ajo", "tomate", "aceite_oliva", "sal"].map(precio);

test("Arreglo 3: la receta de unas sobras dice que no hay que cocinar y no enseña pasos, coste ni modo cocina", async () => {
  ponerWakeLock({ request: vi.fn() });
  location.hash = "#receta/2-cena";
  preparar(hecho({ semana: tanda, preciosUsuario: costes }));
  expect(await screen.findByText("Son las sobras del lunes: no hay que cocinar.")).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Pasos" })).toBeNull();
  expect(screen.queryByText("Sofreír la cebolla, el ajo y la zanahoria.")).toBeNull();
  expect(screen.queryByText(/Coste por ración|Sin precio completo/)).toBeNull();
  expect(screen.queryByRole("button", { name: /pantalla/ })).toBeNull();
  expect(screen.getByRole("heading", { level: 2, name: "Lleva" })).toBeTruthy();
  expect(screen.getByText("200 g")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Volver a la semana" })).toBeTruthy();
});

test("Arreglo 3: la receta que cocina la tanda dice cuántas raciones cocinar y para qué día son las otras", async () => {
  location.hash = "#receta/0-comida";
  preparar(hecho({ semana: tanda }));
  expect(await screen.findByText("Cocina 2 raciones: 1 son para el miércoles.")).toBeTruthy();
  expect(screen.getByRole("heading", { level: 2, name: "Pasos" })).toBeTruthy();
});
