// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../../src/app/App";
import type { Almacen } from "../../src/app/datos/almacen";
import { ESTADO_INICIAL, exportarEstado, type EstadoApp } from "../../src/app/datos/estado";
import type { Motor } from "../../src/app/motor/motor";
import { catalogo } from "../fixtures/catalogo";

const motor: Motor = { generar: async () => ({ ok: false, motivo: "error", detalle: "x" }), comparar: async () => [], cerrar() {} };
const ana = { id: "ana", nombre: "Ana", edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] };
const semana: NonNullable<EstadoApp["semana"]> = {
  creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], fijadas: {}, fuera: [], tachados: [], comprada: false,
  resultado: { ok: true, comidas: [], compra: [], euros: 0, costeIncompleto: false, avisos: [] },
};
const hecho = (extra: Partial<EstadoApp> = {}): EstadoApp => ({ ...structuredClone(ESTADO_INICIAL), asistenteHecho: true, personas: [ana], ...extra });

function preparar(datos: unknown, m: Motor = motor) {
  const escribir = vi.fn(async (_: EstadoApp) => {});
  const borrar = vi.fn(async () => {});
  const almacen: Almacen = { leer: async () => datos, escribir, borrar };
  render(<App motor={m} almacen={almacen} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
  return { escribir, borrar, u: userEvent.setup() };
}
const pulsar = (u: ReturnType<typeof userEvent.setup>, nombre: string) => u.click(screen.getByRole("button", { name: nombre }));

beforeEach(() => { location.hash = ""; });
afterEach(() => { cleanup(); delete document.documentElement.dataset.tema; });

test("con el almacén vacío arranca el asistente y al terminarlo se llega a Semana", async () => {
  const { u } = preparar(undefined);
  await screen.findByText("Paso 1 de 4");
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Ana");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "34");
  await pulsar(u, "Añadir persona");
  for (let i = 0; i < 3; i++) await pulsar(u, "Siguiente");
  await pulsar(u, "Crear mi semana");
  expect(await screen.findByRole("button", { name: "Crear la semana" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Semana" }).getAttribute("aria-current")).toBe("page");
});

test("la primera vez se entra siempre por Semana, aunque la URL traiga otro hash", async () => {
  location.hash = "#compra";
  const { u } = preparar(undefined);
  await screen.findByText("Paso 1 de 4");
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Ana");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "34");
  await pulsar(u, "Añadir persona");
  for (let i = 0; i < 3; i++) await pulsar(u, "Siguiente");
  await pulsar(u, "Crear mi semana");
  await screen.findByRole("navigation");
  expect(screen.getByRole("button", { name: "Semana" }).getAttribute("aria-current")).toBe("page");
  expect(location.hash).toBe("#semana");
});

test("la navegación cambia aria-current y el hash", async () => {
  const { u } = preparar(hecho());
  await screen.findByRole("navigation");
  await pulsar(u, "Compra");
  expect(screen.getByRole("button", { name: "Compra" }).getAttribute("aria-current")).toBe("page");
  expect(screen.getByRole("button", { name: "Semana" }).getAttribute("aria-current")).toBeNull();
  expect(location.hash).toBe("#compra");
  await pulsar(u, "Más");
  expect(location.hash).toBe("#mas");
  await pulsar(u, "Semana");
  expect(location.hash).toBe("#semana");
});

test("al arrancar, el hash elige el destino; uno desconocido abre Semana", async () => {
  location.hash = "#mas";
  preparar(hecho());
  await screen.findByRole("navigation");
  expect(screen.getByRole("button", { name: "Más" }).getAttribute("aria-current")).toBe("page");
  cleanup();
  location.hash = "#nada";
  preparar(hecho());
  await screen.findByRole("navigation");
  expect(screen.getByRole("button", { name: "Semana" }).getAttribute("aria-current")).toBe("page");
});

test("atrás y adelante del navegador (hashchange) cambian de destino", async () => {
  preparar(hecho());
  await screen.findByRole("navigation");
  location.hash = "#compra";
  await waitFor(() => expect(screen.getByRole("button", { name: "Compra" }).getAttribute("aria-current")).toBe("page"));
});

test("el tema se guarda y se aplica con data-tema; Sistema lo quita", async () => {
  const { u, escribir } = preparar(hecho());
  await screen.findByRole("navigation");
  await pulsar(u, "Más");
  await u.click(screen.getByRole("radio", { name: "Oscuro" }));
  expect(document.documentElement.dataset.tema).toBe("oscuro");
  expect(escribir.mock.lastCall?.[0].ajustes.tema).toBe("oscuro");
  await u.click(screen.getByRole("radio", { name: "Claro" }));
  expect(document.documentElement.dataset.tema).toBe("claro");
  await u.click(screen.getByRole("radio", { name: "Sistema" }));
  expect(document.documentElement.dataset.tema).toBeUndefined();
});

test("un tema guardado se aplica al arrancar", async () => {
  const e = hecho();
  e.ajustes.tema = "oscuro";
  preparar(e);
  await screen.findByRole("navigation");
  await waitFor(() => expect(document.documentElement.dataset.tema).toBe("oscuro")); // lo pone un useEffect pasivo, que puede llegar después del findBy
});

test("Borrar todos mis datos: Cancelar no borra; confirmar vacía el almacén y vuelve al asistente", async () => {
  const e = hecho();
  e.ajustes.tema = "oscuro";
  const { u, borrar, escribir } = preparar(e);
  await screen.findByRole("navigation");
  await pulsar(u, "Más");
  await pulsar(u, "Borrar todos mis datos");
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(borrar).not.toHaveBeenCalled();

  await pulsar(u, "Borrar todos mis datos");
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sí, borrar todo" }));
  expect(await screen.findByText("Paso 1 de 4")).toBeTruthy();
  expect(borrar).toHaveBeenCalledOnce();
  expect(screen.queryByRole("navigation")).toBeNull();
  await waitFor(() => expect(document.documentElement.dataset.tema).toBeUndefined()); // quitar data-tema y enfocar el título son efectos pasivos
  expect(escribir).not.toHaveBeenCalled();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Quién come" })));
});

test("una generación en vuelo no escribe el estado antiguo después de borrar", async () => {
  let resolver: (r: Awaited<ReturnType<Motor["generar"]>>) => void = () => {};
  const lento: Motor = { ...motor, generar: () => new Promise((res) => { resolver = res; }) };
  const { u, escribir, borrar } = preparar(hecho(), lento);
  await screen.findByRole("navigation");
  await pulsar(u, "Crear la semana");
  await pulsar(u, "Más");
  await pulsar(u, "Borrar todos mis datos");
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sí, borrar todo" }));
  await screen.findByText("Paso 1 de 4");
  resolver(semana.resultado);
  await act(async () => {}); // deja correr lo pendiente (promesas y efectos)
  expect(borrar).toHaveBeenCalledOnce();
  expect(escribir).not.toHaveBeenCalled();
  expect(screen.getByText("Paso 1 de 4")).toBeTruthy();
});

test("si borrar falla, el diálogo avisa y no se pierde nada", async () => {
  const { u, borrar } = preparar(hecho());
  borrar.mockRejectedValueOnce(new Error("x"));
  await screen.findByRole("navigation");
  await pulsar(u, "Más");
  await pulsar(u, "Borrar todos mis datos");
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sí, borrar todo" }));
  expect(await screen.findByText("No se han podido borrar los datos.")).toBeTruthy();
  expect(screen.getByRole("dialog")).toBeTruthy();
});

const copiaDeMarta = () => exportarEstado(hecho({
  personas: [{ ...ana, id: "marta", nombre: "Marta" }],
  semana: { ...semana, resultado: { ...semana.resultado, comidas: [{ dia: 0, franja: "desayuno", receta: "yogur_miel", comensales: [{ persona: "marta", variante: "base", racion: 1 }] }] } },
}), "2026-12-06");
const archivoJson = (texto: string) => new File([texto], "copia.json", { type: "application/json" });

test("Ya tengo una copia: desde el asistente vacío, cargar una copia válida lleva a Semana con sus datos", async () => {
  const { u, escribir } = preparar(undefined);
  await screen.findByText("Paso 1 de 4");
  await u.upload(screen.getByLabelText("Ya tengo una copia"), archivoJson(copiaDeMarta()));
  await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cargar copia" }));
  expect(await screen.findByRole("link", { name: "Yogur con miel" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Semana" }).getAttribute("aria-current")).toBe("page");
  expect(location.hash).toBe("#semana");
  expect(screen.queryByText("Paso 1 de 4")).toBeNull();
  expect(escribir.mock.lastCall?.[0].personas.map((p) => p.nombre)).toEqual(["Marta"]);
});

test("Ya tengo una copia: al cargarla, el foco va al encabezado de Semana (no se pierde en body)", async () => {
  const { u } = preparar(undefined);
  await screen.findByText("Paso 1 de 4");
  await u.upload(screen.getByLabelText("Ya tengo una copia"), archivoJson(copiaDeMarta()));
  await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cargar copia" }));
  await screen.findByRole("link", { name: "Yogur con miel" });
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: "Semana" }))); // efecto pasivo
});

test("Ya tengo una copia: un archivo no válido se rechaza y el asistente sigue donde estaba", async () => {
  const { u, escribir } = preparar(undefined);
  await screen.findByText("Paso 1 de 4");
  await u.upload(screen.getByLabelText("Ya tengo una copia"), archivoJson("esto no es json"));
  expect((await screen.findByRole("alert")).textContent).toContain("El archivo no es un JSON válido.");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("Paso 1 de 4")).toBeTruthy();
  expect(escribir).not.toHaveBeenCalled();
});

test("Ya tengo una copia solo se ofrece la primera vez y en el primer paso", async () => {
  const { u } = preparar(undefined);
  await screen.findByText("Paso 1 de 4");
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Ana");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "34");
  await pulsar(u, "Siguiente");
  expect(screen.queryByLabelText("Ya tengo una copia")).toBeNull();
  cleanup();
  const otra = preparar(hecho());
  await screen.findByRole("navigation");
  await pulsar(otra.u, "Más");
  await pulsar(otra.u, "Editar hogar y comidas");
  expect(screen.getByText("Paso 1 de 4")).toBeTruthy();
  expect(screen.queryByLabelText("Ya tengo una copia")).toBeNull();
});

test("Editar hogar: cambiar una alergia descarta la semana y avisa", async () => {
  const { u, escribir } = preparar(hecho({ semana }));
  await screen.findByRole("navigation");
  expect(screen.queryByRole("button", { name: "Crear la semana" })).toBeNull(); // la semana sobrevivió a la lectura
  await pulsar(u, "Más");
  await pulsar(u, "Editar hogar y comidas");
  expect(screen.getByText("Paso 1 de 4")).toBeTruthy();
  await pulsar(u, "Siguiente");
  await u.click(within(screen.getByRole("radiogroup", { name: "Cacahuetes para Ana" })).getByRole("radio", { name: "Alergia" }));
  for (let i = 0; i < 2; i++) await pulsar(u, "Siguiente");
  await pulsar(u, "Crear mi semana");
  expect(await screen.findByText("Has cambiado el hogar: crea la semana de nuevo.")).toBeTruthy();
  expect(escribir.mock.lastCall?.[0].semana).toBeNull();
  expect(escribir.mock.lastCall?.[0].personas[0].alergias).toEqual(["cacahuete"]);
  await pulsar(u, "Semana");
  expect(screen.getByRole("button", { name: "Crear la semana" })).toBeTruthy();
});

test("Editar hogar: cambiar la edad también descarta la semana", async () => {
  const { u, escribir } = preparar(hecho({ semana }));
  await screen.findByRole("navigation");
  const avisos = () => screen.getAllByRole("status").map((s) => s.textContent); // el aviso del hogar y la franja de versión nueva (vacía)
  expect(avisos().every((t) => t === "")).toBe(true);
  await pulsar(u, "Más");
  await pulsar(u, "Editar hogar y comidas");
  await pulsar(u, "Quitar a Ana");
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Ana");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "4");
  await pulsar(u, "Añadir persona");
  for (let i = 0; i < 3; i++) await pulsar(u, "Siguiente");
  await pulsar(u, "Crear mi semana");
  await waitFor(() => expect(avisos()).toContain("Has cambiado el hogar: crea la semana de nuevo."));
  expect(escribir.mock.lastCall?.[0].semana).toBeNull();
});

test("Editar hogar: si solo cambian los ajustes, la semana se conserva; Cancelar vuelve sin tocar nada", async () => {
  const { u, escribir } = preparar(hecho({ semana }));
  await screen.findByRole("navigation");
  await pulsar(u, "Más");
  await pulsar(u, "Editar hogar y comidas");
  await pulsar(u, "Cancelar");
  expect(screen.getByRole("button", { name: "Más" }).getAttribute("aria-current")).toBe("page");
  expect(escribir).not.toHaveBeenCalled();

  await pulsar(u, "Editar hogar y comidas");
  for (let i = 0; i < 3; i++) await pulsar(u, "Siguiente");
  await pulsar(u, "Crear mi semana");
  expect(await screen.findByRole("button", { name: "Más" })).toBeTruthy();
  expect(escribir.mock.lastCall?.[0].semana).not.toBeNull();
  expect(screen.queryByText("Has cambiado el hogar: crea la semana de nuevo.")).toBeNull();
});

test("una generación hecha para el hogar anterior se descarta si el hogar cambió mientras tanto", async () => {
  let resolver: (r: Awaited<ReturnType<Motor["generar"]>>) => void = () => {};
  const lento: Motor = { ...motor, generar: () => new Promise((res) => { resolver = res; }) };
  const { u, escribir } = preparar(hecho(), lento);
  await screen.findByRole("navigation");
  await pulsar(u, "Crear la semana");
  await pulsar(u, "Más");
  await pulsar(u, "Editar hogar y comidas");
  await pulsar(u, "Siguiente");
  await u.click(within(screen.getByRole("radiogroup", { name: "Cacahuetes para Ana" })).getByRole("radio", { name: "Alergia" }));
  for (let i = 0; i < 2; i++) await pulsar(u, "Siguiente");
  await pulsar(u, "Crear mi semana");
  await screen.findByText("Has cambiado el hogar: crea la semana de nuevo.");
  resolver(semana.resultado);
  await pulsar(u, "Semana");
  expect(await screen.findByText("Has cambiado el hogar mientras se preparaba la semana: créala de nuevo.")).toBeTruthy();
  expect(screen.queryByText("Has cambiado el hogar: crea la semana de nuevo.")).toBeNull(); // un solo aviso, no dos
  expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  expect(escribir.mock.lastCall?.[0].semana).toBeNull();
  expect(escribir.mock.lastCall?.[0].personas[0].alergias).toEqual(["cacahuete"]);
});

const cambiarAlergia = async (u: ReturnType<typeof userEvent.setup>) => {
  await pulsar(u, "Más");
  await pulsar(u, "Editar hogar y comidas");
  await pulsar(u, "Siguiente");
  await u.click(within(screen.getByRole("radiogroup", { name: "Cacahuetes para Ana" })).getByRole("radio", { name: "Alergia" }));
  for (let i = 0; i < 2; i++) await pulsar(u, "Siguiente");
  await pulsar(u, "Crear mi semana");
};

test("cambiar el hogar limpia el fallo de la generación anterior y el aviso del hogar sí sale", async () => {
  const { u } = preparar(hecho());
  await screen.findByRole("navigation");
  await pulsar(u, "Crear la semana");
  await screen.findByText("No hemos podido generar la semana.");
  await cambiarAlergia(u);
  await screen.findByText("Has cambiado el hogar: crea la semana de nuevo.");
  await pulsar(u, "Semana");
  expect(screen.queryByText("No hemos podido generar la semana.")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("Has cambiado el hogar: crea la semana de nuevo.")).toBeTruthy();
});

test("el aviso del hogar solo se oculta con el fallo de «mientras se preparaba»: otro fallo no lo tapa", async () => {
  let rechazar: (e: Error) => void = () => {};
  const lento: Motor = { ...motor, generar: () => new Promise((_, no) => { rechazar = no; }) };
  const { u } = preparar(hecho(), lento);
  await screen.findByRole("navigation");
  await pulsar(u, "Crear la semana");
  await cambiarAlergia(u);
  await screen.findByText("Has cambiado el hogar: crea la semana de nuevo.");
  rechazar(new Error("se rompió"));
  await pulsar(u, "Semana");
  expect(await screen.findByText("No hemos podido generar la semana. Vuelve a intentarlo.")).toBeTruthy();
  expect(screen.getByText("Has cambiado el hogar: crea la semana de nuevo.")).toBeTruthy();
});

test("una generación que termina mientras el borrado está en curso no vuelve a escribir los datos", async () => {
  let resolver: (r: Awaited<ReturnType<Motor["generar"]>>) => void = () => {};
  const lento: Motor = { ...motor, generar: () => new Promise((res) => { resolver = res; }) };
  const { u, escribir, borrar } = preparar(hecho(), lento);
  let acabarBorrado: () => void = () => {};
  borrar.mockImplementationOnce(() => new Promise<void>((res) => { acabarBorrado = res; }));
  await screen.findByRole("navigation");
  await pulsar(u, "Crear la semana");
  await pulsar(u, "Más");
  await pulsar(u, "Borrar todos mis datos");
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sí, borrar todo" }));
  resolver(semana.resultado); // termina con el borrado a medias
  await act(async () => {}); // deja correr lo pendiente (promesas y efectos)
  acabarBorrado();
  await screen.findByText("Paso 1 de 4");
  await act(async () => {}); // deja correr lo pendiente (promesas y efectos)
  expect(escribir).not.toHaveBeenCalled();
});

test("si borrar falla, la app sigue guardando los cambios", async () => {
  const { u, borrar, escribir } = preparar(hecho());
  borrar.mockRejectedValueOnce(new Error("x"));
  await screen.findByRole("navigation");
  await pulsar(u, "Más");
  await pulsar(u, "Borrar todos mis datos");
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sí, borrar todo" }));
  await screen.findByText("No se han podido borrar los datos.");
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" }));
  await u.click(screen.getByRole("radio", { name: "Oscuro" }));
  expect(escribir.mock.lastCall?.[0].ajustes.tema).toBe("oscuro");
});

test("hoy se calcula en hora local y se recalcula al volver a la pestaña", async () => {
  const dia = (d: number, h: number) => new Date(2026, 11, d, h, 30); // hora local: no depende de la zona del equipo
  const rehecha = { ...semana.resultado };
  const m: Motor = { ...motor, generar: async () => rehecha };
  vi.setSystemTime(dia(6, 0));
  try {
    const escribir = vi.fn(async (_: EstadoApp) => {});
    const almacen: Almacen = { leer: async () => hecho(), escribir, borrar: async () => {} };
    render(<App motor={m} almacen={almacen} cargarCatalogo={async () => catalogo} />); // sin `hoy`
    const u = userEvent.setup();
    await u.click(await screen.findByRole("button", { name: "Crear la semana" }));
    await waitFor(() => expect(escribir.mock.lastCall?.[0].semana?.creada).toBe("2026-12-06")); // con toISOString saldría el 05 en zonas al este de UTC
    vi.setSystemTime(dia(7, 9));
    document.dispatchEvent(new Event("visibilitychange"));
    await u.click(await screen.findByRole("button", { name: "Rehacer lo no fijado" }));
    await waitFor(() => expect(escribir.mock.lastCall?.[0].semana?.creada).toBe("2026-12-07"));
  } finally { vi.useRealTimers(); }
});

test("si App recibe `hoy`, manda esa fecha y no se recalcula", async () => {
  const m: Motor = { ...motor, generar: async () => semana.resultado };
  vi.setSystemTime(new Date(2026, 11, 20, 9, 30));
  try {
    const { escribir, u } = preparar(hecho(), m); // hoy = 2026-12-06
    document.dispatchEvent(new Event("visibilitychange"));
    await u.click(await screen.findByRole("button", { name: "Crear la semana" }));
    await waitFor(() => expect(escribir.mock.lastCall?.[0].semana?.creada).toBe("2026-12-06"));
  } finally { vi.useRealTimers(); }
});

test("Entendido guarda el estado ya validado: los avisos no vuelven a salir en el siguiente arranque", async () => {
  const sucio = { ...hecho(), ajustes: { presupuesto: -5 }, caducaPronto: "x" };
  const { u, escribir } = preparar(sucio);
  expect(await screen.findByText("Se ha ignorado el presupuesto guardado porque era negativo.")).toBeTruthy();
  expect(escribir).not.toHaveBeenCalled();
  await pulsar(u, "Entendido");
  expect(screen.queryByText("Se ha ignorado el presupuesto guardado porque era negativo.")).toBeNull();
  expect(escribir).toHaveBeenCalledOnce();
  expect(escribir.mock.lastCall?.[0].ajustes.presupuesto).toBeNull();
  expect(escribir.mock.lastCall?.[0].personas).toHaveLength(1);
});

test("si los datos guardados no se pudieron leer, Entendido no escribe el estado vacío encima", async () => {
  const escribir = vi.fn(async (_: EstadoApp) => {});
  const almacen: Almacen = { leer: async () => { throw new Error("sin IndexedDB"); }, escribir, borrar: async () => {} };
  render(<App motor={motor} almacen={almacen} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
  await screen.findByText("No se han podido leer tus datos guardados; empezamos de cero.");
  await userEvent.click(screen.getByRole("button", { name: "Entendido" }));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(escribir).not.toHaveBeenCalled();
});

test("cargar una copia reinicia el aviso de «Has cambiado el hogar»", async () => {
  const { u } = preparar(hecho({ semana }));
  await screen.findByRole("navigation");
  await pulsar(u, "Más");
  await pulsar(u, "Editar hogar y comidas");
  await pulsar(u, "Siguiente");
  await u.click(within(screen.getByRole("radiogroup", { name: "Cacahuetes para Ana" })).getByRole("radio", { name: "Alergia" }));
  for (let i = 0; i < 2; i++) await pulsar(u, "Siguiente");
  await pulsar(u, "Crear mi semana");
  expect(await screen.findByText("Has cambiado el hogar: crea la semana de nuevo.")).toBeTruthy();
  location.hash = "#mas/datos";
  const copia = JSON.stringify({ formato: "menu-semanal/datos", version: 1, exportado: "2026-12-01", estado: hecho() });
  await u.upload(await screen.findByLabelText("Cargar copia"), new File([copia], "copia.json", { type: "application/json" }));
  await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cargar copia" }));
  await screen.findByText("Copia cargada.");
  expect(screen.queryByText("Has cambiado el hogar: crea la semana de nuevo.")).toBeNull();
});

test("la navegación inferior respeta el área segura del móvil con una clase, nunca con style (CSP)", async () => {
  preparar(hecho());
  const nav = await screen.findByRole("navigation");
  expect(nav.className).toContain("pb-[env(safe-area-inset-bottom)]");
  expect(nav.hasAttribute("style")).toBe(false);
});
