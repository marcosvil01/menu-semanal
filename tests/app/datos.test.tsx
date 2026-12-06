// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../../src/app/App";
import type { Almacen } from "../../src/app/datos/almacen";
import { ESTADO_INICIAL, exportarEstado, type EstadoApp, type SemanaGuardada } from "../../src/app/datos/estado";
import { ProveedorApp, useApp } from "../../src/app/estado/contexto";
import type { Motor } from "../../src/app/motor/motor";
import { Datos } from "../../src/app/pantallas/Datos";
import { REPO_URL } from "../../src/app/textos";
import { catalogo } from "../fixtures/catalogo";

const motor: Motor = { generar: async () => ({ ok: false, motivo: "error", detalle: "x" }), comparar: async () => [], cerrar() {} };
const persona = (id: string, extra: object = {}) => ({ id, nombre: id, edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [], ...extra });
const semana = (): SemanaGuardada => ({
  creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], fijadas: { "0-desayuno": "yogur_miel" }, fuera: [], tachados: [], comprada: false,
  resultado: { ok: true, comidas: [{ dia: 0, franja: "desayuno", receta: "yogur_miel", comensales: [{ persona: "ana", variante: "base", racion: 1 }] }], compra: [], euros: 3, costeIncompleto: false, avisos: [] },
});
const hecho = (extra: Partial<EstadoApp> = {}): EstadoApp => ({ ...structuredClone(ESTADO_INICIAL), asistenteHecho: true, personas: [persona("ana")], ...extra });
const archivo = (texto: string) => new File([texto], "copia.json", { type: "application/json" });
const subir = (u: ReturnType<typeof userEvent.setup>, f: File) => u.upload(screen.getByLabelText("Cargar copia"), f);

function preparar(inicial: EstadoApp, m: Motor = motor) {
  const escribir = vi.fn(async (_: EstadoApp) => {});
  const almacen: Almacen = { leer: async () => undefined, escribir, borrar: async () => {} };
  render(<ProveedorApp motor={m} almacen={almacen} cat={catalogo} hoy="2026-12-06" inicial={inicial}><Datos onVolver={() => {}} /></ProveedorApp>);
  return { escribir, u: userEvent.setup(), ultimo: () => escribir.mock.calls.at(-1)![0] };
}

beforeEach(() => { location.hash = ""; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); location.hash = ""; });

test("título, Volver, avisos fijos y créditos", async () => {
  const onVolver = vi.fn();
  const escribir = vi.fn(async (_: EstadoApp) => {});
  render(<ProveedorApp motor={motor} almacen={{ leer: async () => undefined, escribir, borrar: async () => {} }} cat={catalogo} hoy="2026-12-06" inicial={hecho()}><Datos onVolver={onVolver} /></ProveedorApp>);
  expect(screen.getByRole("heading", { level: 1, name: "Tus datos" })).toBeTruthy();
  await userEvent.setup().click(screen.getByRole("button", { name: "Volver" }));
  expect(onVolver).toHaveBeenCalledTimes(1);
  for (const t of [
    "Los precios son orientativos y de la web de cada súper: en tienda pueden cambiar.",
    "Alérgenos: revisa siempre la etiqueta.",
    "Las dietas terapéuticas (sin gluten, embarazo…) informan, no prescriben: consulta a tu médico.",
    "Esto no es asesoría nutricional ni jurídica.",
    "Tus datos solo están en este navegador: no se envían a ningún sitio.",
    "Código con licencia MIT.", "Recetas propias con licencia CC BY 4.0.",
  ]) expect(screen.getByText(t)).toBeTruthy();
  const enlace = screen.getByRole("link", { name: "Código en GitHub" }) as HTMLAnchorElement;
  expect(enlace.getAttribute("href")).toBe(REPO_URL);
  expect(enlace.rel).toContain("noopener");
});

test("descargar crea un enlace menu-semanal-<hoy>.json con la copia, lo pulsa y revoca la URL", async () => {
  let blob: Blob | undefined;
  const crear = vi.fn((b: Blob) => { blob = b; return "blob:falso"; });
  const revocar = vi.fn();
  Object.assign(URL, { createObjectURL: crear, revokeObjectURL: revocar });
  const pulsados: { download: string; href: string }[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { pulsados.push({ download: this.download, href: this.href }); });
  const e = hecho({ semana: semana() });
  const { u } = preparar(e);
  fireEvent.click(screen.getByRole("button", { name: "Descargar copia" }));
  expect(revocar).not.toHaveBeenCalled(); // diferido: Safari aún no ha empezado la descarga
  expect(pulsados).toEqual([{ download: "menu-semanal-2026-12-06.json", href: "blob:falso" }]);
  expect(blob!.type).toBe("application/json");
  expect(await blob!.text()).toBe(exportarEstado(e, "2026-12-06"));
  await waitFor(() => expect(revocar).toHaveBeenCalledWith("blob:falso"));
});

test("cargar una copia válida pide confirmar y solo entonces reemplaza el estado", async () => {
  const copia = hecho({ despensa: { lentejas: 500 }, semana: semana() });
  const { u, escribir, ultimo } = preparar(hecho({ personas: [persona("ana"), persona("luis")] }));
  await subir(u, archivo(exportarEstado(copia, "2026-12-01")));
  const d = await screen.findByRole("dialog");
  expect(within(d).getByText("Esto sustituye todo lo que tienes en este navegador.")).toBeTruthy();
  expect(escribir).not.toHaveBeenCalled();
  await u.click(within(d).getByRole("button", { name: "Cancelar" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(escribir).not.toHaveBeenCalled();
  await subir(u, archivo(exportarEstado(copia, "2026-12-01")));
  await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cargar copia" }));
  expect(ultimo()).toEqual(copia);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("Copia cargada.");
});

test("al elegir otro archivo, el «Copia cargada.» anterior desaparece (aunque el nuevo se rechace)", async () => {
  const { u } = preparar(hecho());
  await subir(u, archivo(exportarEstado(hecho({ despensa: { lentejas: 500 } }), "2026-12-01")));
  await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cargar copia" }));
  expect(screen.getByRole("status").textContent).toContain("Copia cargada.");
  await subir(u, archivo("esto no es json"));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.queryByText("Copia cargada.")).toBeNull();
});

test("Review Focus 1: una semana que incumple la alergia de una persona del archivo se descarta y se avisa", async () => {
  const copia = hecho({ personas: [persona("ana", { alergias: ["leche"] })], semana: semana() }); // yogur_miel lleva leche
  const { u, ultimo } = preparar(hecho());
  await subir(u, archivo(exportarEstado(copia, "2026-12-01")));
  await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cargar copia" }));
  expect(ultimo().semana).toBeNull();
  expect(ultimo().personas[0]!.alergias).toEqual(["leche"]);
  const estado = screen.getByRole("status");
  expect(estado.textContent).toContain("Copia cargada.");
  expect(estado.textContent).toContain("Se ha descartado la semana guardada");
});

test("una copia sin personas o con el asistente sin hacer se rechaza y no toca nada", async () => {
  const { u, escribir } = preparar(hecho());
  await subir(u, archivo(exportarEstado(hecho({ personas: [] }), "2026-12-01")));
  expect((await screen.findByRole("alert")).textContent).toBe("Esta copia no tiene personas: no se carga.");
  expect(screen.queryByRole("dialog")).toBeNull();
  await subir(u, archivo(exportarEstado(hecho({ asistenteHecho: false }), "2026-12-01")));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Esta copia no tiene personas: no se carga."));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(escribir).not.toHaveBeenCalled();
});

test("un archivo ilegible muestra los errores y no toca nada", async () => {
  const { u, escribir } = preparar(hecho());
  await subir(u, archivo("esto no es json"));
  expect((await screen.findByRole("alert")).textContent).toContain("El archivo no es un JSON válido.");
  expect(screen.queryByRole("dialog")).toBeNull();
  await subir(u, archivo(JSON.stringify({ formato: "otro", version: 1, estado: {} })));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("no es de datos de menu-semanal"));
  expect(escribir).not.toHaveBeenCalled();
});

test("un archivo de más de 5 MB se rechaza sin leerlo", async () => {
  const { u, escribir } = preparar(hecho());
  const grande = archivo("{}");
  const leer = vi.spyOn(grande, "text");
  Object.defineProperty(grande, "size", { value: 5 * 1024 * 1024 + 1 });
  await subir(u, grande);
  expect((await screen.findByRole("alert")).textContent).toBe("El archivo es demasiado grande.");
  expect(leer).not.toHaveBeenCalled();
  expect(escribir).not.toHaveBeenCalled();
});

test("una generación en curso no pisa la copia cargada", async () => {
  let acabar!: (r: Awaited<ReturnType<Motor["generar"]>>) => void;
  const lento: Motor = { ...motor, generar: () => new Promise((r) => { acabar = r; }) };
  const copia = hecho({ despensa: { lentejas: 500 } });
  const escribir = vi.fn(async (_: EstadoApp) => {});
  function Lanzar() { const { generar } = useApp(); return <button type="button" onClick={() => void generar({})}>Generar</button>; }
  render(<ProveedorApp motor={lento} almacen={{ leer: async () => undefined, escribir, borrar: async () => {} }} cat={catalogo} hoy="2026-12-06" inicial={hecho()}><Lanzar /><Datos onVolver={() => {}} /></ProveedorApp>);
  const u = userEvent.setup();
  await u.click(screen.getByRole("button", { name: "Generar" }));
  await subir(u, archivo(exportarEstado(copia, "2026-12-01")));
  await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cargar copia" }));
  acabar({ ok: true, comidas: [], compra: [], euros: 1, costeIncompleto: false, avisos: [] });
  await waitFor(() => expect(screen.getByRole("button", { name: "Generar" })).toBeTruthy());
  await act(async () => {}); // deja correr lo pendiente (promesas y efectos)
  expect(escribir).toHaveBeenCalledTimes(1);
  expect(escribir.mock.calls[0]![0]).toEqual(copia);
});

test("en la app: Más enlaza a Tus datos, sigue activo y Volver lleva a Más", async () => {
  const almacen: Almacen = { leer: async () => hecho(), escribir: async () => {}, borrar: async () => {} };
  render(<App motor={motor} almacen={almacen} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
  const u = userEvent.setup();
  await u.click(await screen.findByRole("button", { name: "Más" }));
  await u.click(screen.getByRole("link", { name: "Tus datos" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Tus datos" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Más" }).getAttribute("aria-current")).toBe("page");
  await u.click(screen.getByRole("button", { name: "Volver" }));
  expect(location.hash).toBe("#mas");
  expect(screen.getByRole("link", { name: "Tus datos" })).toBeTruthy();
});

test("en la app: una copia sin asistente hecho se rechaza y no saca de Tus datos", async () => {
  const almacen: Almacen = { leer: async () => hecho(), escribir: async () => {}, borrar: async () => {} };
  render(<App motor={motor} almacen={almacen} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
  const u = userEvent.setup();
  location.hash = "#mas/datos";
  await screen.findByRole("heading", { level: 1, name: "Tus datos" });
  await subir(u, archivo(exportarEstado({ ...structuredClone(ESTADO_INICIAL), asistenteHecho: false }, "2026-12-01")));
  expect((await screen.findByRole("alert")).textContent).toBe("Esta copia no tiene personas: no se carga.");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("heading", { level: 1, name: "Tus datos" })).toBeTruthy();
  expect(screen.getByRole("navigation", { name: "Navegación principal" })).toBeTruthy();
});

test("Arreglo 1: una copia con alguna persona ilegible se rechaza entera, con los motivos, y no toca nada", async () => {
  const { u, escribir } = preparar(hecho());
  const copia = hecho({ personas: [persona("ana"), persona("luis", { nombre: "Luis", edad: 0 })] });
  await subir(u, archivo(exportarEstado(copia, "2026-12-01")));
  const alerta = (await screen.findByRole("alert")).textContent!;
  expect(alerta).toContain("Esta copia tiene personas que no se pueden leer: no se carga.");
  expect(alerta).toContain("Se ha descartado a Luis: la edad debe ser un número entero de 1 a 120.");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(escribir).not.toHaveBeenCalled();
});

test("Arreglo 1: lo que no le gusta mal escrito no tumba a la persona: se carga con aviso", async () => {
  const { u, ultimo } = preparar(hecho());
  const copia = hecho({ personas: [persona("ana", { nombre: "Ana", noMeGusta: "lentejas" })] });
  await subir(u, archivo(exportarEstado(copia, "2026-12-01")));
  await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cargar copia" }));
  expect(ultimo().personas.map((p) => p.id)).toEqual(["ana"]);
  expect(ultimo().personas[0]!.noMeGusta).toEqual([]);
});

test("Arreglo 1: el rechazo por falta de personas también enseña los errores del archivo", async () => {
  const { u, escribir } = preparar(hecho());
  const copia = { ...hecho({ personas: [] }), despensa: { lentejas: 1 }, ajustes: { ...hecho().ajustes, presupuesto: -5 } };
  await subir(u, archivo(exportarEstado(copia, "2026-12-01")));
  const alerta = (await screen.findByRole("alert")).textContent!;
  expect(alerta).toContain("Esta copia no tiene personas: no se carga.");
  expect(alerta).toContain("Se ha ignorado el presupuesto guardado porque era negativo.");
  expect(escribir).not.toHaveBeenCalled();
});

test("Arreglo 1: los avisos no fatales salen dentro del diálogo, antes del botón Cargar copia", async () => {
  const { u } = preparar(hecho());
  const copia = hecho({ semana: semana(), personas: [persona("ana", { alergias: ["leche"] })] }); // la semana lleva leche: se descarta con aviso
  await subir(u, archivo(exportarEstado(copia, "2026-12-01")));
  const d = await screen.findByRole("dialog");
  const aviso = within(d).getByText(/Se ha descartado la semana guardada/);
  const boton = within(d).getByRole("button", { name: "Cargar copia" });
  expect(aviso.compareDocumentPosition(boton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
