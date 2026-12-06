// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";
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

// Los encabezados de día (el h2 "Tu semana" es para el foco).
const dias = async () => (await screen.findAllByRole("heading", { level: 2 })).filter((h) => h.textContent !== "Tu semana");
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

function preparar(resultados: (Resultado | Error)[], inicial = estadoInicial(), almacen?: Partial<Almacen>, ui: ReactNode = <Semana />, cat = catalogo, pausa?: Promise<void>) {
  const generar = vi.fn(async (_: EntradaGenerador) => {
    if (pausa) await pausa;
    const r = resultados.shift() ?? buena;
    if (r instanceof Error) throw r;
    return r;
  });
  const motor: Motor = { generar, comparar: async () => [], cerrar() {} };
  const escribir = vi.fn(async () => {});
  const alm: Almacen = { leer: async () => undefined, escribir, borrar: async () => {}, ...almacen };
  render(<ProveedorApp motor={motor} almacen={alm} cat={cat} hoy="2026-12-06" inicial={inicial}>{ui}</ProveedorApp>);
  return { generar, escribir, u: userEvent.setup() };
}

test("sin semana: Crear la semana llama a generar, muestra los 7 días y guarda", async () => {
  const { generar, escribir, u } = preparar([buena]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  expect(generar).toHaveBeenCalledOnce();
  expect(generar.mock.calls[0]![0]).toMatchObject({ cadenas: ["aldi"], hoy: "2026-12-06" });
  expect(await dias()).toHaveLength(7);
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
  expect(await dias()).toHaveLength(7);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("Fijar pasa a Soltar y Rehacer lo no fijado envía esa fijada", async () => {
  const { generar, u } = preparar([buena, buena]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  await dias();
  const fijar = screen.getAllByRole("button", { name: "Fijar" })[0]!; // el lunes y el domingo son una tanda: no se fijan
  await u.click(fijar);
  expect(fijar.textContent).toBe("Soltar");
  expect(fijar.getAttribute("aria-pressed")).toBe("true");
  await u.click(screen.getByRole("button", { name: "Rehacer lo no fijado" }));
  const huecos = generar.mock.calls[1]![0].huecos;
  expect(huecos.filter((h) => h.fijada !== undefined).map((h) => [h.dia, h.franja, h.fijada])).toEqual([[1, "comida", "merluza_horno"]]);
  await u.click(screen.getByRole("button", { name: "Soltar" }));
  expect(screen.getAllByRole("button", { name: "Fijar" })).toHaveLength(5);
});

test("Cambiar abre una hoja con alternativas; elegir una la fija junto con las demás y regenera", async () => {
  const { generar, u } = preparar([buena, buena]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  await dias();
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
  expect(fijadas).toEqual({ 0: elegida.id, 1: "merluza_horno", 2: "macarrones_tomate", 3: "pollo_horno", 4: "ensalada_mixta", 5: "gazpacho" }); // el domingo (sobras del lunes) queda libre
});

test("alérgenos de cada comida con su rótulo", async () => {
  const { u } = preparar([buena]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  await dias();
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
  expect(await dias()).toHaveLength(7);
});

test("las tandas no se pueden fijar y lo dicen", async () => {
  const { u } = preparar([buena]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  await dias();
  expect(screen.getAllByText("Se cocina una vez para dos comidas.")).toHaveLength(2);
  expect(screen.getAllByRole("button", { name: "Cambiar" })).toHaveLength(7);
});

const diferido = () => {
  let abrir!: () => void;
  const pausa = new Promise<void>((ok) => { abrir = ok; });
  return { pausa, abrir };
};

function Host() {
  const [ver, setVer] = useState(true);
  return <><button type="button" onClick={() => setVer((v) => !v)}>Alternar</button>{ver && <Semana />}</>;
}

test("mientras se genera, los botones están deshabilitados y cambiar de pestaña no permite una segunda generación", async () => {
  const { pausa, abrir } = diferido();
  const { generar, u } = preparar([buena], estadoInicial(), undefined, <Host />, catalogo, pausa);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  expect(screen.getByRole("status").textContent).toBe("Preparando tu semana…");
  await u.click(screen.getByRole("button", { name: "Alternar" })); // sale de la pantalla
  await u.click(screen.getByRole("button", { name: "Alternar" })); // vuelve
  expect(screen.getByRole("status").textContent).toBe("Preparando tu semana…");
  const crear = screen.getByRole("button", { name: "Crear la semana" });
  expect((crear as HTMLButtonElement).disabled).toBe(true);
  await u.click(crear);
  abrir();
  await dias();
  expect(generar).toHaveBeenCalledOnce();
  expect(screen.queryByRole("status")).toBeNull();
});

test("con la semana a medias, Fijar, Soltar, Cambiar y Rehacer quedan deshabilitados mientras se regenera", async () => {
  const { pausa, abrir } = diferido();
  const e = estadoInicial();
  e.semana = { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: buena, fijadas: {}, tachados: [], comprada: false };
  const { u } = preparar([buena], e, undefined, <Semana />, catalogo, pausa);
  await u.click(screen.getByRole("button", { name: "Rehacer lo no fijado" }));
  for (const nombre of ["Fijar", "Cambiar", "Rehacer lo no fijado"]) {
    for (const b of screen.getAllByRole("button", { name: nombre })) expect((b as HTMLButtonElement).disabled, nombre).toBe(true);
  }
  abrir();
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
});

test("la hoja atrapa el foco; al elegir, el foco va al mensaje de estado", async () => {
  const { pausa, abrir } = diferido();
  const e = estadoInicial();
  e.semana = { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: buena, fijadas: {}, tachados: [], comprada: false };
  const { u } = preparar([buena], e, undefined, <Semana />, catalogo, pausa);
  await u.click(screen.getAllByRole("button", { name: "Cambiar" })[1]!);
  const hoja = screen.getByRole("dialog");
  const botones = within(hoja).getAllByRole("button");
  expect(document.activeElement).toBe(hoja);
  for (let i = 0; i < botones.length * 2 + 1; i++) {
    await u.tab();
    expect(hoja.contains(document.activeElement), `Tab ${i}`).toBe(true);
  }
  await u.tab({ shift: true });
  await u.tab({ shift: true });
  expect(hoja.contains(document.activeElement)).toBe(true);
  hoja.focus();
  await u.tab({ shift: true });
  expect(document.activeElement).toBe(botones[botones.length - 1]);

  await u.click(botones[0]!);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("status"));
  abrir();
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Tu semana" })); // el estado desaparece: el foco no cae en body
});

test("tras Cambiar solo queda fijada la elegida, no todas las comidas", async () => {
  const e = estadoInicial();
  e.semana = { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: buena, fijadas: {}, tachados: [], comprada: false };
  const { generar, escribir, u } = preparar([buena], e);
  await u.click(screen.getAllByRole("button", { name: "Cambiar" })[1]!); // martes
  const hoja = screen.getByRole("dialog");
  const elegida = within(hoja).getAllByRole("button")[0]!;
  await u.click(elegida);
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  expect(generar.mock.calls[0]![0].huecos.filter((h) => h.fijada)).toHaveLength(5); // al generador, las comidas sueltas y la elegida
  expect(screen.getAllByRole("button", { name: "Soltar" })).toHaveLength(1);
  const guardado = (escribir.mock.calls.at(-1) as unknown as [EstadoApp])[0].semana!.fijadas;
  expect(Object.keys(guardado)).toEqual(["1-comida"]);
});

const semanaCon = (avisos: string[]): Partial<EstadoApp> => ({ semana: { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: { ...buena, avisos }, fijadas: {}, tachados: [], comprada: false } });

test("el aviso de precios orientativos del núcleo no se muestra nunca (la app pone el suyo), con o sin precios reales", () => {
  const avisos = ["Precios orientativos: revisa en tienda.", "Otro aviso"];
  preparar([], estadoInicial({ ...semanaCon(avisos), preciosPersonales: precios }));
  expect(screen.getByText("Otro aviso")).toBeTruthy();
  expect(screen.queryByText("Precios orientativos: revisa en tienda.")).toBeNull();
  cleanup();
  preparar([], estadoInicial(semanaCon(avisos)));
  expect(screen.getByText("Otro aviso")).toBeTruthy();
  expect(screen.queryByText("Precios orientativos: revisa en tienda.")).toBeNull();
  expect(screen.getAllByText(/Precios orientativos/)).toHaveLength(1); // solo el de la app
});

test("los avisos «Sin precio para X» se juntan en una sola línea y el resto se deja tal cual", () => {
  preparar([], estadoInicial(semanaCon([
    "Menú calculado con el método simple.",
    "Sin precio para Pollo: no está incluido en el total.",
    "Sin precio para Calabacín: no está incluido en el total.",
    "Sin precio para Sal fina: no está incluido en el total.",
    "No hemos podido poner Gazpacho el Lunes (comida): no encaja en ese hueco (comensales, tiempo o franja).",
  ])));
  expect(screen.getByText("Sin precio (no cuentan en el total): Pollo, Calabacín, Sal fina.")).toBeTruthy();
  expect(screen.queryByText(/^Sin precio para/)).toBeNull();
  expect(screen.getByText("Menú calculado con el método simple.")).toBeTruthy();
  expect(screen.getByText(/^No hemos podido poner Gazpacho/)).toBeTruthy();
});

// Catálogo pequeño con los casos de alérgenos que el fixture no tiene.
const ing = (id: string, alergenos: Cat["ingredientes"][number]["alergenos"], alergenosRevisado = true): Cat["ingredientes"][number] =>
  ({ id, nombre: id, unidad: "g", seccion: "despensa", alergenos, alergenosRevisado, etiquetas: [] });
type Cat = typeof catalogo;
const linea = (ingrediente: string) => ({ ingrediente, cantidadPorRacion: 10, texto: ingrediente });
const receta = (id: string, ingredientes: string[], variantes?: Cat["recetas"][number]["variantes"]): Cat["recetas"][number] =>
  ({ id, nombre: `Plato ${id}`, franjas: ["comida"], tiempoMin: 10, categoria: "verdura", ingredientes: ingredientes.map(linea), pasos: [], tanda: false, congelable: false, ...(variantes ? { variantes } : {}) });
const chico: Cat = {
  productos: [],
  ingredientes: [ing("pan", { gluten: "contiene", sesamo: "trazas" }), ing("caldo", {}, false), ing("leche", { leche: "contiene", sesamo: "trazas" }), ing("bebida", { sesamo: "contiene" })],
  recetas: [
    receta("a", ["pan", "caldo"]), // el caldo sin revisar pone todo en "sin datos", sésamo incluido (peor caso)
    receta("c", ["pan"]),
    receta("b", ["leche"], [{ id: "sin_lactosa", nombre: "Sin lactosa", sustituye: { leche: "bebida" } }]),
  ],
};
const comida = (dia: number, receta: string, miembros: { persona: string; variante: string }[]) =>
  ({ dia, franja: "comida" as const, receta, comensales: miembros.map((m) => ({ ...m, racion: 1 })) });

test("alérgenos: contiene, puede contener y sin datos, con la receta base si no hay comensales o la variante no existe", () => {
  const comidas = [
    comida(0, "a", [{ persona: "ana", variante: "base" }]),
    comida(1, "a", []),
    comida(2, "a", [{ persona: "ana", variante: "no_existe" }]),
    comida(3, "no_esta", [{ persona: "ana", variante: "base" }]),
    comida(4, "c", [{ persona: "ana", variante: "base" }]),
  ];
  const semana = { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi" as const], resultado: { ...buena, comidas }, fijadas: {}, tachados: [], comprada: false };
  preparar([], estadoInicial({ semana }), undefined, <Semana />, chico);
  expect(screen.getAllByText("Contiene: gluten")).toHaveLength(4);
  expect(screen.getAllByText("Puede contener: sésamo")).toHaveLength(1);
  expect(screen.getAllByText(/^Sin datos: crustáceos, huevo, pescado/)).toHaveLength(3);
  expect(screen.getAllByText("Sin datos de alérgenos.")).toHaveLength(1);
});

test("alérgenos: con comensales de variantes distintas se muestra la unión con el peor nivel de cada uno", () => {
  const dos = comida(0, "b", [{ persona: "ana", variante: "base" }, { persona: "luis", variante: "sin_lactosa" }]);
  const soloLuis = comida(1, "b", [{ persona: "luis", variante: "sin_lactosa" }]);
  const soloAna = comida(2, "b", [{ persona: "ana", variante: "base" }]);
  const semana = { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi" as const], resultado: { ...buena, comidas: [dos, soloLuis, soloAna] }, fijadas: {}, tachados: [], comprada: false };
  preparar([], estadoInicial({ semana }), undefined, <Semana />, chico);
  // base: leche contiene + sésamo trazas; sin lactosa: sésamo contiene. Unión: leche contiene y sésamo contiene (el peor).
  expect(screen.getAllByText("Contiene: leche, sésamo")).toHaveLength(1);
  expect(screen.getAllByText("Contiene: sésamo")).toHaveLength(1); // solo la variante
  expect(screen.getAllByText("Contiene: leche")).toHaveLength(1); // solo la base
  expect(screen.getAllByText("Puede contener: sésamo")).toHaveLength(1);
  expect(screen.queryByText(/^Sin datos/)).toBeNull();
});

test("con semana, la barra lleva el aviso fijo de revisar la etiqueta; sin semana no", () => {
  preparar([], estadoInicial());
  expect(screen.queryByText("Revisa siempre la etiqueta.")).toBeNull();
  cleanup();
  preparar([], estadoInicial({ semana: { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: buena, fijadas: {}, tachados: [], comprada: false } }));
  expect(screen.getByText("Revisa siempre la etiqueta.")).toBeTruthy();
});

test("sin ningún precio en la compra no se enseña 0,00 € ni el presupuesto", () => {
  const sinPrecio = { ingrediente: "pollo", necesidad: 400, envases: [], euros: null, sobrante: 0, sinPrecio: true };
  const con = (compra: Extract<Resultado, { ok: true }>["compra"]): Partial<EstadoApp> => ({ semana: { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: { ...buena, euros: 0, compra }, fijadas: {}, tachados: [], comprada: false } });
  preparar([], estadoInicial(con([sinPrecio])));
  expect(screen.getByText("Compra: sin precios todavía")).toBeTruthy();
  expect(screen.queryByText(/0,00/)).toBeNull();
  cleanup();
  const conPrecio = { ingrediente: "lentejas", necesidad: 400, envases: [], euros: 1.2, sobrante: 0, sinPrecio: false };
  preparar([], estadoInicial(con([sinPrecio, conPrecio])));
  expect(screen.queryByText("Compra: sin precios todavía")).toBeNull();
  expect(screen.getByText(/^Compra: .* de 60 €$/)).toBeTruthy();
});
