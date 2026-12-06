// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import type { Almacen } from "../../src/app/datos/almacen";
import { ESTADO_INICIAL, type EstadoApp } from "../../src/app/datos/estado";
import { ProveedorApp } from "../../src/app/estado/contexto";
import type { Motor } from "../../src/app/motor/motor";
import { Semana } from "../../src/app/pantallas/Semana";
import type { EntradaGenerador, Resultado } from "../../src/core";
import { catalogo } from "../fixtures/catalogo";
import { precios } from "../fixtures/precios";

const RECETAS = ["lentejas_verduras", "merluza_horno", "macarrones_tomate", "pollo_horno", "ensalada_mixta", "gazpacho", "lentejas_verduras"];
const comensales = [{ persona: "ana", variante: "base", racion: 1 }];
const buena: Extract<Resultado, { ok: true }> = {
  ok: true, compra: [], euros: 47.3, costeIncompleto: false, avisos: ["Aviso de prueba"],
  comidas: RECETAS.map((receta, dia) => ({ dia, franja: "comida" as const, receta, comensales, ...(dia === 6 ? { sobrasDe: { dia: 0, franja: "comida" as const } } : {}) })),
};

const estadoInicial = (extra: Partial<EstadoApp> = {}): EstadoApp => {
  const e = structuredClone(ESTADO_INICIAL);
  e.asistenteHecho = true;
  e.personas = [{ id: "ana", nombre: "Ana", edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] }];
  e.ajustes.presupuesto = 60;
  e.ajustes.comidas = { desayuno: Array(7).fill(false), comida: Array(7).fill(true), cena: Array(7).fill(false) };
  return { ...e, ...extra };
};

function preparar(resultados: (Resultado | Error)[], inicial = estadoInicial(), almacen?: Partial<Almacen>) {
  const generar = vi.fn(async (_: EntradaGenerador) => {
    const r = resultados.shift() ?? buena;
    if (r instanceof Error) throw r;
    return r;
  });
  const motor: Motor = { generar, comparar: async () => [], cerrar() {} };
  const escribir = vi.fn(async () => {});
  const alm: Almacen = { leer: async () => undefined, escribir, borrar: async () => {}, ...almacen };
  render(<ProveedorApp motor={motor} almacen={alm} cat={catalogo} hoy="2026-12-06" inicial={inicial}><Semana /></ProveedorApp>);
  return { generar, escribir, u: userEvent.setup() };
}

test("sin semana: Crear la semana llama a generar, muestra los 7 días y guarda", async () => {
  const { generar, escribir, u } = preparar([buena]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  expect(generar).toHaveBeenCalledOnce();
  expect(generar.mock.calls[0]![0]).toMatchObject({ cadenas: ["aldi"], hoy: "2026-12-06" });
  expect(await screen.findAllByRole("heading", { level: 2 })).toHaveLength(7);
  expect(screen.getByRole("heading", { level: 2, name: "Lunes" })).toBeTruthy();
  const guardado = (escribir.mock.calls[0] as unknown as [EstadoApp])[0].semana!;
  expect(guardado).toMatchObject({ creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], comprada: false });
  expect(screen.getByText("Compra: 47,30 € de 60 €")).toBeTruthy();
  expect(screen.getByText("Aviso de prueba")).toBeTruthy();
  expect(screen.getByText("Legumbre 1 · Pescado 1")).toBeTruthy();
  expect(screen.getByText("Sobras del lunes")).toBeTruthy();
});

test("sin presupuesto suficiente: texto exacto con euros en coma", async () => {
  const { u } = preparar([{ ok: false, motivo: "presupuesto", minimo: 43.1 }]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  expect(await screen.findByText("Con 60 € no llega: lo más barato que encontramos es 43,10 €.")).toBeTruthy();
});

test("pocas recetas y error del núcleo", async () => {
  const { u } = preparar([{ ok: false, motivo: "pocas_recetas", franja: "cena", disponibles: 3, necesarias: 5 }, { ok: false, motivo: "error", detalle: "Algo falló dentro." }]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  expect(await screen.findByText("Solo hay 3 recetas posibles para cenas con vuestras restricciones; hacen falta 5.")).toBeTruthy();
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  expect(await screen.findByText("Algo falló dentro.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
});

test("un motor que rechaza muestra el mensaje y Reintentar vuelve a llamar", async () => {
  const { generar, u } = preparar([new Error("Se rompió el worker.")]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  expect(await screen.findByText("No hemos podido preparar la semana. Se rompió el worker.")).toBeTruthy();
  await u.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(generar).toHaveBeenCalledTimes(2);
  expect(await screen.findAllByRole("heading", { level: 2 })).toHaveLength(7);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("Fijar pasa a Soltar y Rehacer lo no fijado envía esa fijada", async () => {
  const { generar, u } = preparar([buena, buena]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  await screen.findAllByRole("heading", { level: 2 });
  const fijar = screen.getAllByRole("button", { name: "Fijar" })[1]!;
  await u.click(fijar);
  expect(fijar.textContent).toBe("Soltar");
  expect(fijar.getAttribute("aria-pressed")).toBe("true");
  await u.click(screen.getByRole("button", { name: "Rehacer lo no fijado" }));
  const huecos = generar.mock.calls[1]![0].huecos;
  expect(huecos.filter((h) => h.fijada !== undefined).map((h) => [h.dia, h.franja, h.fijada])).toEqual([[1, "comida", "merluza_horno"]]);
  await u.click(screen.getByRole("button", { name: "Soltar" }));
  expect(screen.getAllByRole("button", { name: "Fijar" })).toHaveLength(7);
});

test("Cambiar abre una hoja con alternativas; elegir una la fija junto con las demás y regenera", async () => {
  const { generar, u } = preparar([buena, buena]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  await screen.findAllByRole("heading", { level: 2 });
  await u.click(screen.getAllByRole("button", { name: "Cambiar" })[0]!);
  const hoja = screen.getByRole("dialog");
  const opciones = within(hoja).getAllByRole("button").filter((b) => b.textContent !== "Cerrar");
  expect(opciones.length).toBeGreaterThan(0);
  expect(opciones.length).toBeLessThanOrEqual(3);
  const nombre = opciones[0]!.querySelector("span")!.textContent!;
  const elegida = catalogo.recetas.find((r) => r.nombre === nombre)!;
  expect(RECETAS).not.toContain(elegida.id);
  await u.click(opciones[0]!);
  expect(screen.queryByRole("dialog")).toBeNull();
  const fijadas = Object.fromEntries(generar.mock.calls[1]![0].huecos.filter((h) => h.fijada).map((h) => [`${h.dia}`, h.fijada]));
  expect(fijadas).toEqual({ 0: elegida.id, 1: "merluza_horno", 2: "macarrones_tomate", 3: "pollo_horno", 4: "ensalada_mixta", 5: "gazpacho", 6: "lentejas_verduras" });
});

test("alérgenos de cada comida con su rótulo", async () => {
  const { u } = preparar([buena]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  await screen.findAllByRole("heading", { level: 2 });
  expect(screen.getAllByText(/^Contiene: .*gluten/).length).toBeGreaterThan(0);
});

test("sin precios reales se ve el aviso; con precios no", () => {
  preparar([]);
  expect(screen.getByText("Precios orientativos: añade los tuyos para un coste real.")).toBeTruthy();
});

test("con precios reales no hay aviso de orientativos", () => {
  preparar([], estadoInicial({ preciosPersonales: precios }));
  expect(screen.queryByText(/Precios orientativos/)).toBeNull();
});

test("si guardar falla, la app sigue y avisa", async () => {
  const { u } = preparar([buena], estadoInicial(), { escribir: async () => { throw new Error("cuota"); } });
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  expect(await screen.findByText("No se han podido guardar los cambios en este navegador.")).toBeTruthy();
  expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(7);
});
