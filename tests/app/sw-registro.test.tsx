// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../../src/app/App";
import type { Almacen } from "../../src/app/datos/almacen";
import { ESTADO_INICIAL, type EstadoApp } from "../../src/app/datos/estado";
import type { Motor } from "../../src/app/motor/motor";
import { ErrorBoundary } from "../../src/app/ui/ErrorBoundary";
import { hayVersionNueva, olvidarVersionNueva, recargarConVersionNueva, recargarDesdeFallo, registrarSW } from "../../src/app/sw-registro";
import { catalogo } from "../fixtures/catalogo";

type Oyente = () => void;
/** EventTarget mínimo para los falsos: guarda los oyentes y permite dispararlos. */
class Falso {
  oyentes: Record<string, Oyente[]> = {};
  addEventListener(tipo: string, f: Oyente) { (this.oyentes[tipo] ??= []).push(f); }
  emitir(tipo: string) { for (const f of this.oyentes[tipo] ?? []) f(); }
}
type Espera = { postMessage: ReturnType<typeof vi.fn>; state: string };
const registroFalso = (extra: { waiting?: Espera | null; installing?: object | null } = {}) =>
  Object.assign(new Falso(), { waiting: null, installing: null, update: vi.fn(async () => {}) }, extra);
const contenedorFalso = (reg: object, controller: object | null) => {
  const c = Object.assign(new Falso(), { controller, register: vi.fn(async (_: string) => reg) });
  return c as unknown as ServiceWorkerContainer & Falso & { register: ReturnType<typeof vi.fn> };
};
const esperaFalsa = (): Espera => ({ postMessage: vi.fn(), state: "installed" });
const CONTROLADA = { activo: true };

const recargar = vi.fn();
beforeEach(() => { olvidarVersionNueva(); recargar.mockClear(); });
afterEach(() => { cleanup(); location.hash = ""; });

test("registra /sw.js; sin un SW esperando no hay aviso", async () => {
  const c = contenedorFalso(registroFalso(), CONTROLADA);
  await registrarSW(c, recargar);
  expect(c.register).toHaveBeenCalledWith("/sw.js");
  expect(hayVersionNueva()).toBe(false);
});

test("un SW esperando con la app ya controlada se ofrece como versión nueva", async () => {
  await registrarSW(contenedorFalso(registroFalso({ waiting: esperaFalsa() }), CONTROLADA), recargar);
  expect(hayVersionNueva()).toBe(true);
});

test("un SW que se instala con la app controlada se ofrece; en la primera instalación (sin controlador), no", async () => {
  for (const [controller, esperado] of [[CONTROLADA, true], [null, false]] as const) {
    olvidarVersionNueva();
    const instalando = Object.assign(new Falso(), { state: "installing" });
    const reg = registroFalso({ installing: instalando });
    await registrarSW(contenedorFalso(reg, controller), recargar);
    reg.emitir("updatefound");
    instalando.state = "installed";
    instalando.emitir("statechange");
    expect(hayVersionNueva()).toBe(esperado);
  }
});

test("si el registro falla, la app sigue sin aviso ni error", async () => {
  const c = contenedorFalso({}, null);
  c.register.mockRejectedValueOnce(new Error("no"));
  await expect(registrarSW(c, recargar)).resolves.toBeUndefined();
  expect(hayVersionNueva()).toBe(false);
});

test("recargar manda 'saltar' al SW que espera y recarga cuando cambia el controlador", async () => {
  const waiting = esperaFalsa();
  const c = contenedorFalso(registroFalso({ waiting }), CONTROLADA);
  await registrarSW(c, recargar);
  recargarConVersionNueva();
  expect(waiting.postMessage).toHaveBeenCalledWith({ tipo: "saltar" });
  expect(recargar).not.toHaveBeenCalled();
  c.emitir("controllerchange");
  expect(recargar).toHaveBeenCalledTimes(1);
});

test("pulsar «Recargar» dos veces no repite el mensaje", async () => {
  const waiting = esperaFalsa();
  await registrarSW(contenedorFalso(registroFalso({ waiting }), CONTROLADA), recargar);
  recargarConVersionNueva();
  recargarConVersionNueva();
  expect(waiting.postMessage).toHaveBeenCalledTimes(1);
});

test("varias pestañas: un controllerchange que no pedimos ofrece recargar, y «Recargar» recarga directamente sin mensaje", async () => {
  const waiting = esperaFalsa();
  const c = contenedorFalso(registroFalso(), CONTROLADA);
  await registrarSW(c, recargar);
  expect(hayVersionNueva()).toBe(false);
  c.emitir("controllerchange"); // otra pestaña activó la versión nueva
  expect(hayVersionNueva()).toBe(true);
  recargarConVersionNueva();
  expect(recargar).toHaveBeenCalledTimes(1);
  expect(waiting.postMessage).not.toHaveBeenCalled();
});

test("varias pestañas: si el SW en espera ya está activo al pulsar «Recargar», se recarga directamente", async () => {
  const waiting = esperaFalsa();
  await registrarSW(contenedorFalso(registroFalso({ waiting }), CONTROLADA), recargar);
  waiting.state = "activated"; // otra pestaña lo activó mientras tanto
  recargarConVersionNueva();
  expect(waiting.postMessage).not.toHaveBeenCalled();
  expect(recargar).toHaveBeenCalledTimes(1);
});

test("el claim de la primera instalación (página sin controlador) no ofrece nada", async () => {
  const c = contenedorFalso(registroFalso(), null);
  await registrarSW(c, recargar);
  c.emitir("controllerchange");
  expect(hayVersionNueva()).toBe(false);
});

test("al volver a la pestaña se busca una versión nueva; oculta, no", async () => {
  const reg = registroFalso();
  await registrarSW(contenedorFalso(reg, CONTROLADA), recargar);
  const estado = (v: "visible" | "hidden") => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v }); document.dispatchEvent(new Event("visibilitychange")); };
  estado("hidden");
  expect(reg.update).not.toHaveBeenCalled();
  estado("visible");
  expect(reg.update).toHaveBeenCalledTimes(1);
  reg.update.mockRejectedValueOnce(new Error("sin red"));
  estado("visible"); // un fallo (sin red) no rompe nada
  expect(reg.update).toHaveBeenCalledTimes(2);
});

// ---- el aviso en App ----
const motor: Motor = { generar: async () => ({ ok: false, motivo: "error", detalle: "x" }), comparar: async () => [], cerrar() {} };
const ana = { id: "ana", nombre: "Ana", edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] };
const hecho = (): EstadoApp => ({ ...structuredClone(ESTADO_INICIAL), asistenteHecho: true, personas: [ana] });
const montar = (datos: () => unknown = hecho) => {
  const almacen: Almacen = { leer: async () => datos(), escribir: async () => {}, borrar: async () => {} };
  render(<App motor={motor} almacen={almacen} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
};

test("App: sin versión nueva no hay franja", async () => {
  montar();
  await screen.findByRole("navigation", { name: "Navegación principal" });
  expect(screen.queryByText("Hay una versión nueva.")).toBeNull();
});

test("App: con una versión nueva aparece la franja y 'Recargar' la aplica; la app sigue usable", async () => {
  const waiting = esperaFalsa();
  const c = contenedorFalso(registroFalso({ waiting }), CONTROLADA);
  montar();
  await screen.findByRole("navigation", { name: "Navegación principal" });
  const estados = screen.getAllByRole("status");
  await registrarSW(c, recargar);
  expect(await screen.findByText("Hay una versión nueva.")).toBeTruthy();
  // El contenedor role="status" ya estaba montado: se llena, no aparece de golpe.
  expect(screen.getAllByRole("status")).toEqual(estados);
  const u = userEvent.setup();
  await u.click(screen.getByRole("button", { name: "Compra" })); // no bloquea nada
  expect(screen.getByRole("heading", { name: "Compra" })).toBeTruthy();
  await u.click(screen.getByRole("button", { name: "Recargar" }));
  expect(waiting.postMessage).toHaveBeenCalledWith({ tipo: "saltar" });
  c.emitir("controllerchange");
  expect(recargar).toHaveBeenCalledTimes(1);
});

test("App: la franja también sale durante el asistente", async () => {
  montar(() => undefined);
  await screen.findByText("Paso 1 de 4");
  await registrarSW(contenedorFalso(registroFalso({ waiting: esperaFalsa() }), CONTROLADA), recargar);
  expect(await screen.findByText("Hay una versión nueva.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Recargar" })).toBeTruthy();
});

// ---- una versión rota no deja al usuario atrapado ----
test("App: en el estado de error del catálogo también sale la franja de versión nueva", async () => {
  const almacen: Almacen = { leer: async () => hecho(), escribir: async () => {}, borrar: async () => {} };
  render(<App motor={motor} almacen={almacen} cargarCatalogo={async () => { throw new Error("x"); }} hoy="2026-12-06" />);
  await screen.findByText("No se ha podido cargar el catálogo.");
  await registrarSW(contenedorFalso(registroFalso({ waiting: esperaFalsa() }), CONTROLADA), recargar);
  expect(await screen.findByText("Hay una versión nueva.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Recargar" })).toBeTruthy();
});

test("App: mientras carga el catálogo también sale la franja de versión nueva", async () => {
  const almacen: Almacen = { leer: async () => hecho(), escribir: async () => {}, borrar: async () => {} };
  render(<App motor={motor} almacen={almacen} cargarCatalogo={() => new Promise(() => {})} hoy="2026-12-06" />);
  await screen.findByText("Cargando…");
  await registrarSW(contenedorFalso(registroFalso({ waiting: esperaFalsa() }), CONTROLADA), recargar);
  expect(await screen.findByText("Hay una versión nueva.")).toBeTruthy();
});

test("ErrorBoundary: un hijo que lanza muestra el aviso y la franja de versión nueva sigue funcionando", async () => {
  const consola = vi.spyOn(console, "error").mockImplementation(() => {});
  const Bomba = (): never => { throw new Error("roto"); };
  const alRecargar = vi.fn();
  render(<ErrorBoundary recargar={alRecargar}><Bomba /></ErrorBoundary>);
  expect(screen.getByText("Algo ha fallado.")).toBeTruthy();
  const u = userEvent.setup();
  await u.click(screen.getByRole("button", { name: "Recargar página" }));
  expect(alRecargar).toHaveBeenCalledTimes(1);
  // La franja funciona con la app rota: llega una versión nueva y «Recargar» la aplica.
  const waiting = esperaFalsa();
  const c = contenedorFalso(registroFalso({ waiting }), CONTROLADA);
  await registrarSW(c, recargar);
  expect(await screen.findByText("Hay una versión nueva.")).toBeTruthy();
  await u.click(screen.getByRole("button", { name: "Recargar" }));
  expect(waiting.postMessage).toHaveBeenCalledWith({ tipo: "saltar" });
  consola.mockRestore();
});

test("la franja: «Recargar» tiene un anillo de foco que contrasta con el fondo de acento", async () => {
  montar();
  await screen.findByRole("navigation", { name: "Navegación principal" });
  await registrarSW(contenedorFalso(registroFalso({ waiting: esperaFalsa() }), CONTROLADA), recargar);
  const clases = (await screen.findByRole("button", { name: "Recargar" })).className.split(/\s+/);
  expect(clases).toContain("focus-visible:outline-acento-tinta");
  expect(clases).not.toContain("focus-visible:outline-acento"); // el anillo del acento sobre bg-acento no se vería
});

test("recargarDesdeFallo: sin versión nueva, busca una y luego recarga (en ese orden)", async () => {
  const orden: string[] = [];
  const reg = registroFalso();
  reg.update = vi.fn(async () => { orden.push("update"); });
  await registrarSW(contenedorFalso(reg, CONTROLADA), () => { orden.push("recarga"); });
  await recargarDesdeFallo();
  expect(orden).toEqual(["update", "recarga"]);
});

test("recargarDesdeFallo: si la búsqueda falla (sin red), recarga igualmente", async () => {
  const reg = registroFalso();
  reg.update = vi.fn(async () => { throw new Error("sin red"); });
  await registrarSW(contenedorFalso(reg, CONTROLADA), recargar);
  await recargarDesdeFallo();
  expect(recargar).toHaveBeenCalledTimes(1);
});

test("recargarDesdeFallo: con una versión nueva en espera hace lo mismo que la franja", async () => {
  const waiting = esperaFalsa();
  await registrarSW(contenedorFalso(registroFalso({ waiting }), CONTROLADA), recargar);
  await recargarDesdeFallo();
  expect(waiting.postMessage).toHaveBeenCalledWith({ tipo: "saltar" });
  expect(recargar).not.toHaveBeenCalled(); // recarga cuando la versión nueva toma el mando
});

test("ErrorBoundary: «Recargar página» busca una versión nueva antes de recargar", async () => {
  const consola = vi.spyOn(console, "error").mockImplementation(() => {});
  const reg = registroFalso();
  await registrarSW(contenedorFalso(reg, CONTROLADA), recargar);
  const Bomba = (): never => { throw new Error("roto"); };
  render(<ErrorBoundary><Bomba /></ErrorBoundary>);
  await userEvent.setup().click(screen.getByRole("button", { name: "Recargar página" }));
  await vi.waitFor(() => expect(recargar).toHaveBeenCalledTimes(1));
  expect(reg.update).toHaveBeenCalledTimes(1);
  consola.mockRestore();
});

test("App: en el asistente, el espaciador bajo la franja suma el área segura inferior", async () => {
  montar(() => undefined);
  await screen.findByText("Paso 1 de 4");
  await registrarSW(contenedorFalso(registroFalso({ waiting: esperaFalsa() }), CONTROLADA), recargar);
  await screen.findByText("Hay una versión nueva.");
  const espaciador = [...document.querySelectorAll("[aria-hidden='true']")].find((e) => e.className.includes("h-[calc(5rem+env(safe-area-inset-bottom))]"));
  expect(espaciador).toBeTruthy();
});
