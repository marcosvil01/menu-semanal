// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import type { Almacen } from "../../src/app/datos/almacen";
import { cadenasDe, entradaDesdeEstado } from "../../src/app/datos/entrada";
import { ESTADO_INICIAL, type Clave, type EstadoApp, type SemanaGuardada } from "../../src/app/datos/estado";
import { ProveedorApp, useApp } from "../../src/app/estado/contexto";
import { ErrorMotor, type Motor } from "../../src/app/motor/motor";
import { Semana } from "../../src/app/pantallas/Semana";
import { generarSemana, type ComparacionSuper, type EntradaGenerador, type Resultado } from "../../src/core";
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

test("al generar se guarda la despensa con la que se generó, para «Aprovecha de tu despensa»", async () => {
  const { escribir, u } = preparar([buena], estadoInicial({ despensa: { lentejas: 300, sal: 0 } }));
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  await dias();
  const guardada = (escribir.mock.calls.at(-1) as unknown as [EstadoApp])[0];
  expect(guardada.semana!.despensaAlGenerar).toEqual({ lentejas: 300, sal: 0 });
  expect(guardada.semana!.despensaAlGenerar).not.toBe(guardada.despensa); // una copia: cambiar la despensa después no la toca
});

test("sin semana: Crear la semana llama a generar, muestra los 7 días y guarda", async () => {
  const { generar, escribir, u } = preparar([buena]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  expect(generar).toHaveBeenCalledOnce();
  expect(generar.mock.calls[0]![0]).toMatchObject({ cadenas: ["aldi"], hoy: "2026-12-06" });
  expect(await dias()).toHaveLength(7);
  expect(screen.getByRole("heading", { level: 2, name: "Lunes" })).toBeTruthy();
  const guardado = (escribir.mock.calls[0] as unknown as [EstadoApp])[0].semana!;
  expect(guardado).toMatchObject({ creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], comprada: false });
  expect(screen.getByText("Compra: 47,30 € de 60 € (orientativo)")).toBeTruthy(); // buena no trae compra: sin ofertas, el total es orientativo
  expect(screen.getByText("Aviso de prueba")).toBeTruthy();
  expect(screen.getByText("Legumbre 1 · Pescado 1")).toBeTruthy();
  expect(screen.getAllByText("Sobras del lunes (ya contado)")).toHaveLength(1); // una sola línea visible en la tarjeta
  expect(screen.queryByText(/^Ya contado en el/)).toBeNull();
  expect(screen.getAllByText("Sobras del lunes", { selector: "li" })).toHaveLength(1); // el motivo, dentro de «¿Por qué este plato?»
});

test("sin presupuesto suficiente: texto exacto con euros en coma", async () => {
  const { u } = preparar([{ ok: false, motivo: "presupuesto", minimo: 43.1 }]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  expect(await screen.findByText("Con 60 € no llega: lo más barato que encontramos es 43,10 €.")).toBeTruthy();
});

test("pocas recetas y error del núcleo", async () => {
  const { u } = preparar([{ ok: false, motivo: "pocas_recetas", franja: "cena", disponibles: 3, necesarias: 5 }, { ok: false, motivo: "error", detalle: "TypeError: x is undefined" }]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  expect(await screen.findByText("Solo hay 3 recetas posibles para cenas con vuestras restricciones; hacen falta 5.")).toBeTruthy();
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  // Un fallo del núcleo no se arregla repitiendo la misma petición: ni «Vuelve a intentarlo» ni Reintentar.
  expect(await screen.findByText("No hemos podido generar la semana.")).toBeTruthy();
  expect(screen.queryByText(/Vuelve a intentarlo/)).toBeNull();
  expect(screen.queryByText(/TypeError/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
});

test("un motor que rechaza muestra el mensaje y Reintentar vuelve a llamar", async () => {
  const { generar, u } = preparar([new Error("Se rompió el worker.")]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  expect(await screen.findByText("No hemos podido generar la semana. Vuelve a intentarlo.")).toBeTruthy();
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
  e.semana = { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: buena, fijadas: {}, fuera: [], tachados: [], comprada: false };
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
  e.semana = { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: buena, fijadas: {}, fuera: [], tachados: [], comprada: false };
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
  // El estado desaparece y el foco no cae en body; lo mueve un useEffect pasivo tras acabar la generación (fuera de act), puede llegar después del waitFor.
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Tu semana" })));
});

test("tras Cambiar solo queda fijada la elegida, no todas las comidas", async () => {
  const e = estadoInicial();
  e.semana = { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: buena, fijadas: {}, fuera: [], tachados: [], comprada: false };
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

const semanaCon = (avisos: string[]): Partial<EstadoApp> => ({ semana: { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: { ...buena, avisos }, fijadas: {}, fuera: [], tachados: [], comprada: false } });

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

test("los avisos «Sin precio para X» del núcleo no se repiten: los ingredientes sin precio van en la lista plegable del bloque y el resto de avisos se deja tal cual", async () => {
  const sin = (ingrediente: string) => ({ ingrediente, necesidad: 400, envases: [], euros: null, sobrante: 0, sinPrecio: true });
  const e = estadoInicial(semanaCon([
    "Menú calculado con el método simple.",
    "Sin precio para Pollo: no está incluido en el total.",
    "Sin precio para Calabacín: no está incluido en el total.",
    "No hemos podido poner Gazpacho el Lunes (comida): no encaja en ese hueco (comensales, tiempo o franja).",
  ]));
  e.semana!.resultado = { ...e.semana!.resultado, compra: [sin("pollo"), sin("calabacin")] } as typeof buena;
  const { u } = preparar([], e);
  expect(screen.queryByText(/^Sin precio para/)).toBeNull();
  expect(screen.queryByText(/Sin precio .no cuentan/)).toBeNull();
  await u.click(screen.getByText("2 ingredientes sin precio"));
  expect(screen.getByText("Pollo", { selector: "li" })).toBeTruthy();
  expect(screen.getByText("Calabacín", { selector: "li" })).toBeTruthy();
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
  const semana = { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi" as const], resultado: { ...buena, comidas }, fijadas: {}, fuera: [], tachados: [], comprada: false };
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
  const semana = { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi" as const], resultado: { ...buena, comidas: [dos, soloLuis, soloAna] }, fijadas: {}, fuera: [], tachados: [], comprada: false };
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
  preparar([], estadoInicial({ semana: { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: buena, fijadas: {}, fuera: [], tachados: [], comprada: false } }));
  expect(screen.getByText("Revisa siempre la etiqueta.")).toBeTruthy();
});

test("sin ningún precio en la compra no se enseña 0,00 € ni el presupuesto", () => {
  const sinPrecio = { ingrediente: "pollo", necesidad: 400, envases: [], euros: null, sobrante: 0, sinPrecio: true };
  const con = (compra: Extract<Resultado, { ok: true }>["compra"]): Partial<EstadoApp> => ({ semana: { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: { ...buena, euros: 0, compra }, fijadas: {}, fuera: [], tachados: [], comprada: false } });
  preparar([], estadoInicial(con([sinPrecio])));
  expect(screen.getByText("Sin precios todavía")).toBeTruthy();
  expect(screen.getByText("1 ingrediente sin precio")).toBeTruthy();
  expect(screen.queryByText("Sin precios: el total no cuenta.")).toBeNull();
  expect(screen.queryByText(/faltan precios/)).toBeNull();
  expect(screen.queryByText(/0,00/)).toBeNull();
  cleanup();
  const conPrecio = { ingrediente: "lentejas", necesidad: 400, envases: [], euros: 1.2, sobrante: 0, sinPrecio: false };
  preparar([], estadoInicial(con([sinPrecio, conPrecio])));
  expect(screen.queryByText("Sin precios todavía")).toBeNull();
  expect(screen.getByText("Coste incompleto: faltan precios de algunos ingredientes.")).toBeTruthy();
  expect(screen.getByText(/^Compra: .* de 60 €/)).toBeTruthy();
});

const conSemana = (extra: Partial<EstadoApp> = {}): EstadoApp => {
  const e = estadoInicial(extra);
  e.semana ??= { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: buena, fijadas: {}, fuera: [], tachados: [], comprada: false };
  return e;
};
// Cada comida es un <li> con su enlace a la receta: así se llega a sus botones sin depender del orden.
const tarjeta = (clave: string) => (document.querySelector(`a[href="#receta/${clave}"]`) as HTMLElement).closest("li") as HTMLElement;

const precio = (ingrediente: string) => ({ cadena: "aldi" as const, ingrediente, euros: 1, cantidad: 1000, fecha: "2026-12-01" });
const DE_LENTEJAS = ["lentejas", "zanahoria", "cebolla", "ajo", "tomate", "aceite_oliva", "sal"];

test("cada comida dice sus raciones y, con precio completo, lo que cuesta (por sus raciones); sin precios no hay coste", () => {
  // Lentejas (el lunes cocina la tanda: 2 raciones, a 0,37 € cada una) con precio de todos sus ingredientes; el resto no tiene precio completo.
  const e = conSemana({ preciosUsuario: DE_LENTEJAS.map(precio) });
  e.semana = { ...e.semana!, resultado: { ...buena, comidas: buena.comidas.map((c) => (c.dia === 0 ? { ...c, comensales: [{ persona: "ana", variante: "base", racion: 2 }] } : c)) } };
  preparar([], e);
  expect(within(tarjeta("0-comida")).getByText("2 raciones")).toBeTruthy();
  expect(within(tarjeta("0-comida")).getByText("0,73 €")).toBeTruthy(); // 0,365 × 2 (se redondea al final): el origen ya incluye las dos comidas
  const domingo = tarjeta("6-comida");
  expect(within(domingo).getByText("1 ración")).toBeTruthy();
  expect(within(domingo).getByText("Sobras del lunes (ya contado)")).toBeTruthy();
  expect(within(domingo).queryByText(/^Ya contado en el/)).toBeNull();
  expect(within(domingo).queryByText(/^\d+,\d{2} €$/)).toBeNull(); // las sobras no cuentan dos veces (el «Cuesta … por ración» del desplegable es por ración)
  expect(screen.queryAllByText(/^\d+,\d{2} €/)).toHaveLength(1); // las demás recetas no tienen precio completo
  cleanup();
  preparar([], conSemana());
  expect(screen.getAllByText("1 ración")).toHaveLength(7);
  expect(screen.queryAllByText(/\d,\d{2} €/).filter((n) => n.closest("li"))).toHaveLength(0);
});

test("sin precios reales, el coste de la comida lleva la etiqueta «orientativo»", () => {
  const cat = { ...catalogo, ingredientes: catalogo.ingredientes.map((i) => (DE_LENTEJAS.includes(i.id) ? { ...i, precioOrientativo: { euros: 1, cantidad: 1000, fecha: "2026-12-01" } } : i)) };
  preparar([], conSemana(), undefined, <Semana />, cat);
  expect(within(tarjeta("0-comida")).getByText("0,37 € (orientativo)")).toBeTruthy();
});

test("«¿Por qué este plato?» es un desplegable con las frases de porQue", async () => {
  const { u } = preparar([], conSemana({ preciosPersonales: precios, despensa: { merluza: 300 } }));
  expect(screen.getAllByText("¿Por qué este plato?")).toHaveLength(6);
  expect(tarjeta("3-comida").querySelector("details")).toBeNull(); // sin nada que decir (el pollo no tiene precio completo), no hay desplegable
  const detalles = tarjeta("1-comida").querySelector("details")!;
  expect(detalles.open).toBe(false);
  await u.click(within(tarjeta("1-comida")).getByText("¿Por qué este plato?"));
  expect(detalles.open).toBe(true);
  expect(within(detalles).getByText(/^Cuesta \d+,\d{2} € por ración$/)).toBeTruthy();
  expect(within(tarjeta("6-comida")).getByText("Sobras del lunes", { selector: "li" })).toBeTruthy();
});

test("Como fuera quita el hueco: genera sin él, lo guarda en fuera y Volver a planificar lo deshace", async () => {
  const sinMartes = { ...buena, comidas: buena.comidas.filter((c) => c.dia !== 1) };
  const { generar, escribir, u } = preparar([sinMartes, buena], conSemana({ semana: { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: buena, fijadas: { "1-comida": "merluza_horno", "2-comida": "macarrones_tomate" }, fuera: [], tachados: [], comprada: false } }));
  await u.click(within(tarjeta("1-comida")).getByRole("button", { name: "Como fuera" }));
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  const huecos = generar.mock.calls[0]![0].huecos;
  expect(huecos.some((h) => h.dia === 1)).toBe(false);
  // el generador recibe las comidas sueltas (sin el martes ni la tanda) y el estado guarda solo las del usuario sin el martes
  expect(huecos.filter((h) => h.fijada).map((h) => `${h.dia}:${h.fijada}`)).toEqual(["2:macarrones_tomate", "3:pollo_horno", "4:ensalada_mixta", "5:gazpacho"]);
  const guardada = (escribir.mock.calls.at(-1) as unknown as [EstadoApp])[0].semana!;
  expect(guardada.fuera).toEqual(["1-comida"]);
  expect(guardada.fijadas).toEqual({ "2-comida": "macarrones_tomate" });
  const martes = screen.getByRole("region", { name: "Martes" });
  expect(within(martes).getByText("Fuera de casa")).toBeTruthy();
  expect(within(martes).queryByText("Sin comidas")).toBeNull();

  await u.click(within(martes).getByRole("button", { name: "Volver a planificar" }));
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  expect(generar.mock.calls[1]![0].huecos.some((h) => h.dia === 1)).toBe(true);
  expect((escribir.mock.calls.at(-1) as unknown as [EstadoApp])[0].semana!.fuera).toEqual([]);
  expect(screen.queryByText("Fuera de casa")).toBeNull();
});

test("Como fuera conserva lo que ya estaba fuera al regenerar con Rehacer", async () => {
  const e = conSemana();
  e.semana = { ...e.semana!, resultado: { ...buena, comidas: buena.comidas.filter((c) => c.dia !== 1) }, fuera: ["1-comida"] };
  const { generar, escribir, u } = preparar([e.semana.resultado], e);
  await u.click(screen.getByRole("button", { name: "Rehacer lo no fijado" }));
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  expect(generar.mock.calls[0]![0].huecos.some((h) => h.dia === 1)).toBe(false);
  expect((escribir.mock.calls.at(-1) as unknown as [EstadoApp])[0].semana!.fuera).toEqual(["1-comida"]);
});

test("Mover: la hoja lista los huecos y desactiva los que no valen con su motivo (Review Focus 3)", async () => {
  const { generar, escribir, u } = preparar([], conSemana());
  await u.click(within(tarjeta("1-comida")).getByRole("button", { name: "Mover" }));
  const hoja = screen.getByRole("dialog");
  const boton = (dia: string) => within(hoja).getByRole("button", { name: new RegExp(`^${dia}`) });
  const desactivado = (b: HTMLElement) => b.getAttribute("aria-disabled") === "true";
  const motivo = (b: HTMLElement) => document.getElementById(b.getAttribute("aria-describedby") ?? "")?.textContent;
  // la merluza (35 min) no cabe el miércoles (30 min entre semana): sigue a la vista, desactivado y con su motivo enlazado
  expect(desactivado(boton("Miércoles"))).toBe(true);
  expect(motivo(boton("Miércoles"))).toBe("Merluza al horno con patatas tarda 35 min y ese día tienes 30.");
  // el lunes y el domingo son una tanda
  for (const dia of ["Lunes", "Domingo"]) { expect(desactivado(boton(dia))).toBe(true); expect(motivo(boton(dia))).toBe("Las comidas de una tanda no se pueden mover."); }
  // pulsar uno desactivado no hace nada
  await u.click(boton("Miércoles"));
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(escribir).not.toHaveBeenCalled();
  // el sábado (60 min) sí
  expect(desactivado(boton("Sábado"))).toBe(false);
  expect(boton("Sábado").getAttribute("aria-describedby")).toBeNull();
  await u.click(boton("Sábado"));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(generar).not.toHaveBeenCalled(); // mover no regenera
  expect(within(screen.getByRole("region", { name: "Sábado" })).getByRole("link", { name: "Merluza al horno con patatas" })).toBeTruthy();
  expect(within(screen.getByRole("region", { name: "Martes" })).getByRole("link", { name: "Gazpacho" })).toBeTruthy();
  const guardada = (escribir.mock.calls.at(-1) as unknown as [EstadoApp])[0].semana!;
  expect(guardada.resultado.compra).toEqual(buena.compra);
  expect(guardada.resultado.euros).toBe(buena.euros);
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Tu semana" }));
});

test("Mover no aparece en las comidas de una tanda, y Escape cierra la hoja sin mover nada", async () => {
  const { escribir, u } = preparar([], conSemana());
  expect(screen.getAllByRole("button", { name: "Mover" })).toHaveLength(5);
  expect(within(tarjeta("0-comida")).queryByRole("button", { name: "Mover" })).toBeNull();
  const abrir = within(tarjeta("2-comida")).getByRole("button", { name: "Mover" });
  await u.click(abrir);
  expect(within(screen.getByRole("dialog")).getByRole("button", { name: /^Jueves/ }) as HTMLButtonElement).toBeTruthy();
  await u.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(abrir);
  expect(escribir).not.toHaveBeenCalled();
});

test("mientras se regenera, Mover y Como fuera también quedan deshabilitados", async () => {
  const { pausa, abrir } = diferido();
  const { u } = preparar([buena], conSemana(), undefined, <Semana />, catalogo, pausa);
  await u.click(screen.getByRole("button", { name: "Rehacer lo no fijado" }));
  for (const nombre of ["Mover", "Como fuera"]) {
    for (const b of screen.getAllByRole("button", { name: nombre })) expect((b as HTMLButtonElement).disabled, nombre).toBe(true);
  }
  abrir();
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
});

test("Como fuera en el origen de una tanda, con el optimizador real: la otra mitad queda libre, sin sobras hacia el hueco fuera ni avisos de fijadas imposibles (Review Focus 4)", async () => {
  const base = estadoInicial();
  base.ajustes.presupuesto = null;
  base.ajustes.comidas = structuredClone(ESTADO_INICIAL.ajustes.comidas);
  const r = await generarSemana(entradaDesdeEstado(base, catalogo, "2026-12-06", cadenasDe(base.ajustes)));
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  const sobras = r.comidas.find((c) => c.sobrasDe);
  expect(sobras, "el catálogo de prueba debe dar al menos una tanda con estos ajustes").toBeDefined();
  const origen = `${sobras!.sobrasDe!.dia}-${sobras!.sobrasDe!.franja}` as Clave;
  const semana: SemanaGuardada = { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: r, fijadas: {}, fuera: [], tachados: [], comprada: false };
  const escribir = vi.fn(async () => {});
  const motor: Motor = { generar: generarSemana, comparar: async () => [], cerrar() {} };
  const almacen: Almacen = { leer: async () => undefined, escribir, borrar: async () => {}, };
  render(<ProveedorApp motor={motor} almacen={almacen} cat={catalogo} hoy="2026-12-06" inicial={{ ...base, semana }}><Semana /></ProveedorApp>);
  const u = userEvent.setup();

  await u.click(within(tarjeta(origen)).getByRole("button", { name: "Como fuera" }));
  await waitFor(() => expect(escribir).toHaveBeenCalled(), { timeout: 50_000 });
  const guardada = (escribir.mock.calls.at(-1) as unknown as [EstadoApp])[0].semana!;
  expect(guardada.fuera).toEqual([origen]);
  expect(guardada.resultado.comidas.some((c) => `${c.dia}-${c.franja}` === origen)).toBe(false);
  expect(guardada.resultado.comidas.filter((c) => c.sobrasDe && `${c.sobrasDe.dia}-${c.sobrasDe.franja}` === origen)).toEqual([]);
  expect(guardada.resultado.avisos.filter((a) => a.startsWith("No hemos podido poner"))).toEqual([]);
  expect(screen.getAllByText("Fuera de casa")).toHaveLength(1);
}, 60_000);

test("Como fuera con un motor que falla: fuera no cambia, no sale «Fuera de casa» y Reintentar repite la petición con fuera", async () => {
  const { generar, escribir, u } = preparar([new Error("Se rompió el worker.")], conSemana());
  await u.click(within(tarjeta("1-comida")).getByRole("button", { name: "Como fuera" }));
  expect(await screen.findByText("No hemos podido generar la semana. Vuelve a intentarlo.")).toBeTruthy();
  expect(screen.queryByText("Fuera de casa")).toBeNull();
  expect(escribir).not.toHaveBeenCalled(); // la semana guardada sigue siendo la de antes, con su fuera: []
  expect(within(tarjeta("1-comida")).getByRole("link", { name: "Merluza al horno con patatas" })).toBeTruthy();

  await u.click(screen.getByRole("button", { name: "Reintentar" }));
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  expect(generar).toHaveBeenCalledTimes(2);
  expect(generar.mock.calls[1]![0].huecos.some((h) => h.dia === 1)).toBe(false); // el reintento también deja el martes fuera
  expect((escribir.mock.calls.at(-1) as unknown as [EstadoApp])[0].semana!.fuera).toEqual(["1-comida"]);
});

test("en la hoja Mover, con el primer destino desactivado, Tab y Shift+Tab no sacan el foco de la hoja", async () => {
  const { u } = preparar([], conSemana());
  await u.click(within(tarjeta("1-comida")).getByRole("button", { name: "Mover" }));
  const hoja = screen.getByRole("dialog");
  const botones = within(hoja).getAllByRole("button");
  expect(botones[0]!.getAttribute("aria-disabled")).toBe("true"); // el lunes es una tanda
  for (let i = 0; i < botones.length * 2 + 1; i++) {
    await u.tab();
    expect(hoja.contains(document.activeElement), `Tab ${i}`).toBe(true);
  }
  hoja.focus();
  await u.tab({ shift: true });
  expect(document.activeElement).toBe(botones[botones.length - 1]);
  await u.tab();
  expect(document.activeElement).toBe(botones[0]);
  await u.tab({ shift: true });
  expect(document.activeElement).toBe(botones[botones.length - 1]);
});

test("en la hoja Mover, Enter en un destino que no vale no mueve nada; en uno que vale, sí", async () => {
  const { u, escribir } = preparar([], conSemana());
  await u.click(within(tarjeta("1-comida")).getByRole("button", { name: "Mover" }));
  const hoja = screen.getByRole("dialog");
  const botones = within(hoja).getAllByRole("button");
  const malo = botones.find((b) => b.getAttribute("aria-disabled") === "true")!;
  malo.focus();
  await u.keyboard("{Enter}");
  expect(screen.getByRole("dialog")).toBeTruthy(); // sigue abierta
  expect(escribir).not.toHaveBeenCalled();
  expect(within(tarjeta("1-comida")).getByRole("link", { name: "Merluza al horno con patatas" })).toBeTruthy();

  botones.find((b) => b.getAttribute("aria-disabled") === "false")!.focus();
  await u.keyboard("{Enter}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(escribir).toHaveBeenCalled();
});

function Comparador() {
  const { comparar, comparando } = useApp();
  return <><button type="button" onClick={() => void comparar()}>Comparar a mano</button><p>{comparando ? "comparando sí" : "comparando no"}</p></>;
}

test("mientras se compara, Rehacer, Cambiar, Como fuera, Mover y Volver a planificar quedan desactivados y generar no hace nada", async () => {
  let sale!: (f: ComparacionSuper[]) => void;
  const generar = vi.fn(async (_: EntradaGenerador) => buena as Resultado);
  const motor: Motor = { generar, comparar: () => new Promise((ok) => { sale = ok; }), cerrar() {} };
  const e = estadoInicial();
  e.ajustes.comidas.cena[3] = true;
  e.semana = { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: buena, fijadas: {}, fuera: ["3-cena"], tachados: [], comprada: false };
  const alm: Almacen = { leer: async () => undefined, escribir: async () => {}, borrar: async () => {} };
  render(<ProveedorApp motor={motor} almacen={alm} cat={catalogo} hoy="2026-12-06" inicial={e}><Semana /><Comparador /></ProveedorApp>);
  const u = userEvent.setup();
  await u.click(screen.getByRole("button", { name: "Comparar a mano" }));
  expect(screen.getByText("comparando sí")).toBeTruthy();
  for (const nombre of ["Rehacer lo no fijado", "Cambiar", "Como fuera", "Mover", "Volver a planificar"]) {
    for (const b of screen.getAllByRole("button", { name: nombre })) expect((b as HTMLButtonElement).disabled, nombre).toBe(true);
  }
  sale([]);
  await screen.findByText("comparando no");
  expect((screen.getByRole("button", { name: "Rehacer lo no fijado" }) as HTMLButtonElement).disabled).toBe(false);
  expect(generar).not.toHaveBeenCalled();
});

const AVISO_COMPRADA = "Ya compraste esta semana: la lista nueva no tendrá en cuenta lo que compraste.";
const compradaCon = (extra: Partial<SemanaGuardada> = {}): EstadoApp => {
  const e = conSemana();
  e.ajustes.comidas.cena[3] = true;
  e.semana = { ...e.semana!, comprada: true, ...extra };
  return e;
};

test("con la compra hecha, Rehacer pide confirmar: Cancelar no genera, Seguir sí", async () => {
  const { generar, u } = preparar([buena], compradaCon());
  await u.click(screen.getByRole("button", { name: "Rehacer lo no fijado" }));
  const dialogo = screen.getByRole("dialog");
  expect(within(dialogo).getByText(AVISO_COMPRADA)).toBeTruthy();
  await u.click(within(dialogo).getByRole("button", { name: "Cancelar" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(generar).not.toHaveBeenCalled();
  await u.click(screen.getByRole("button", { name: "Rehacer lo no fijado" }));
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Seguir" }));
  await waitFor(() => expect(generar).toHaveBeenCalledOnce());
});

test("con la compra hecha, Cambiar, Como fuera y Volver a planificar también piden confirmar", async () => {
  const { generar, u } = preparar([buena, buena], compradaCon({ fuera: ["3-cena"], resultado: buena }));
  // Cambiar: la hoja de alternativas solo se abre tras confirmar.
  await u.click(within(tarjeta("1-comida")).getByRole("button", { name: "Cambiar" }));
  expect(screen.getByText(AVISO_COMPRADA)).toBeTruthy();
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  await u.click(within(tarjeta("1-comida")).getByRole("button", { name: "Cambiar" }));
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Seguir" }));
  expect(screen.getByRole("dialog", { name: "Cambiar por otra receta" })).toBeTruthy();
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cerrar" }));
  expect(generar).not.toHaveBeenCalled();

  await u.click(within(tarjeta("1-comida")).getByRole("button", { name: "Como fuera" }));
  expect(screen.getByText(AVISO_COMPRADA)).toBeTruthy();
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" }));
  expect(generar).not.toHaveBeenCalled();

  await u.click(screen.getByRole("button", { name: "Volver a planificar" }));
  expect(screen.getByText(AVISO_COMPRADA)).toBeTruthy();
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Seguir" }));
  await waitFor(() => expect(generar).toHaveBeenCalledOnce());
});

test("sin la compra hecha no se pide confirmación", async () => {
  const { generar, u } = preparar([buena], conSemana());
  await u.click(screen.getByRole("button", { name: "Rehacer lo no fijado" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(() => expect(generar).toHaveBeenCalledOnce());
});

test("el tope de tiempo del motor sale como «Ha tardado demasiado», sin el texto técnico", async () => {
  const { u } = preparar([new ErrorMotor("El optimizador ha tardado demasiado.", true)]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  expect(await screen.findByText("Ha tardado demasiado. Vuelve a intentarlo.")).toBeTruthy();
  expect(screen.queryByText(/optimizador/)).toBeNull();
  expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
});

test("la hoja Cambiar muestra los alérgenos de cada alternativa", async () => {
  const { u } = preparar([], conSemana());
  await u.click(within(tarjeta("1-comida")).getByRole("button", { name: "Cambiar" }));
  const hoja = screen.getByRole("dialog", { name: "Cambiar por otra receta" });
  const revuelto = within(hoja).getAllByRole("button").find((b) => b.textContent!.includes("Revuelto de espinacas"))!;
  expect(within(revuelto).getByText("Contiene: huevo")).toBeTruthy();
});

const semanaConFuente = (fuente: "usuario" | "orientativo"): SemanaGuardada => ({
  creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], fijadas: {}, fuera: [], tachados: [], comprada: false,
  resultado: { ...buena, avisos: [], compra: [{ ingrediente: "lentejas", necesidad: 1, envases: [{ oferta: { producto: "p", cadena: "aldi", cantidad: 1000, euros: 1, fuente, fecha: "2026-12-01", antiguo: false }, unidades: 1 }], euros: 1, sobrante: 0, sinPrecio: false }] },
});

test("Arreglo 5: con semana guardada el aviso sale de la semana, no de los precios de ahora", () => {
  preparar([], estadoInicial({ preciosPersonales: precios, semana: semanaConFuente("orientativo") }));
  expect(screen.getByText("Precios orientativos: añade los tuyos para un coste real.")).toBeTruthy();
  cleanup();
  preparar([], estadoInicial({ semana: semanaConFuente("usuario") }));
  expect(screen.queryByText(/Precios orientativos/)).toBeNull();
});

test("la hoja de «Cambiar» respeta las zonas seguras (abajo y a los lados) con clases, nunca con style (CSP)", async () => {
  const { u } = preparar([buena]);
  await u.click(screen.getByRole("button", { name: "Crear la semana" }));
  await dias();
  await u.click(screen.getAllByRole("button", { name: "Cambiar" })[0]!);
  const hoja = screen.getByRole("dialog");
  expect(hoja.className).toContain("pb-[calc(1rem+env(safe-area-inset-bottom))]");
  expect(hoja.className).toContain("pl-[calc(1rem+env(safe-area-inset-left))]");
  expect(hoja.className).toContain("pr-[calc(1rem+env(safe-area-inset-right))]");
  expect(hoja.hasAttribute("style")).toBe(false);
});
