// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../../src/app/App";
import type { Almacen } from "../../src/app/datos/almacen";
import { ESTADO_INICIAL, type EstadoApp } from "../../src/app/datos/estado";
import type { Motor } from "../../src/app/motor/motor";
import { hayVersionNueva, olvidarVersionNueva, recargarConVersionNueva, registrarSW } from "../../src/app/sw-registro";
import { catalogo } from "../fixtures/catalogo";

type Oyente = () => void;
/** EventTarget mínimo para los falsos: guarda los oyentes y permite dispararlos. */
class Falso {
  oyentes: Record<string, Oyente[]> = {};
  addEventListener(tipo: string, f: Oyente) { (this.oyentes[tipo] ??= []).push(f); }
  emitir(tipo: string) { for (const f of this.oyentes[tipo] ?? []) f(); }
}
const contenedorFalso = (reg: object, controller: object | null) => {
  const c = Object.assign(new Falso(), { controller, register: vi.fn(async (_: string) => reg) });
  return c as unknown as ServiceWorkerContainer & Falso & { register: ReturnType<typeof vi.fn> };
};

const recargar = vi.fn();
beforeEach(() => { olvidarVersionNueva(); recargar.mockClear(); });
afterEach(() => { cleanup(); location.hash = ""; });

test("registra /sw.js; sin un SW esperando no hay aviso", async () => {
  const c = contenedorFalso(Object.assign(new Falso(), { waiting: null, installing: null }), { activo: true });
  await registrarSW(c, recargar);
  expect(c.register).toHaveBeenCalledWith("/sw.js");
  expect(hayVersionNueva()).toBe(false);
});

test("un SW esperando con la app ya controlada se ofrece como versión nueva", async () => {
  const waiting = { postMessage: vi.fn() };
  await registrarSW(contenedorFalso(Object.assign(new Falso(), { waiting, installing: null }), { activo: true }));
  expect(hayVersionNueva()).toBe(true);
});

test("un SW que se instala con la app controlada se ofrece; en la primera instalación (sin controlador), no", async () => {
  for (const [controller, esperado] of [[{ activo: true }, true], [null, false]] as const) {
    olvidarVersionNueva();
    const instalando = Object.assign(new Falso(), { state: "installing" });
    const reg = Object.assign(new Falso(), { waiting: null, installing: instalando });
    await registrarSW(contenedorFalso(reg, controller));
    reg.emitir("updatefound");
    instalando.state = "installed";
    instalando.emitir("statechange");
    expect(hayVersionNueva()).toBe(esperado);
  }
});

test("si el registro falla, la app sigue sin aviso ni error", async () => {
  const c = contenedorFalso({}, null);
  c.register.mockRejectedValueOnce(new Error("no"));
  await expect(registrarSW(c)).resolves.toBeUndefined();
  expect(hayVersionNueva()).toBe(false);
});

test("recargar manda 'saltar' al SW que espera y recarga cuando cambia el controlador", async () => {
  const waiting = { postMessage: vi.fn() };
  const c = contenedorFalso(Object.assign(new Falso(), { waiting, installing: null }), { activo: true });
  await registrarSW(c, recargar);
  recargarConVersionNueva();
  expect(waiting.postMessage).toHaveBeenCalledWith({ tipo: "saltar" });
  expect(recargar).not.toHaveBeenCalled();
  c.emitir("controllerchange");
  expect(recargar).toHaveBeenCalledTimes(1);
});

// ---- el aviso en App ----
const motor: Motor = { generar: async () => ({ ok: false, motivo: "error", detalle: "x" }), comparar: async () => [], cerrar() {} };
const ana = { id: "ana", nombre: "Ana", edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] };
const hecho = (): EstadoApp => ({ ...structuredClone(ESTADO_INICIAL), asistenteHecho: true, personas: [ana] });
const montar = () => {
  const almacen: Almacen = { leer: async () => hecho(), escribir: async () => {}, borrar: async () => {} };
  render(<App motor={motor} almacen={almacen} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
};

test("App: sin versión nueva no hay franja", async () => {
  montar();
  await screen.findByRole("navigation", { name: "Navegación principal" });
  expect(screen.queryByText("Hay una versión nueva.")).toBeNull();
});

test("App: con una versión nueva aparece la franja y 'Recargar' la aplica; la app sigue usable", async () => {
  const waiting = { postMessage: vi.fn() };
  const c = contenedorFalso(Object.assign(new Falso(), { waiting, installing: null }), { activo: true });
  montar();
  await screen.findByRole("navigation", { name: "Navegación principal" });
  await registrarSW(c, recargar);
  expect(await screen.findByText("Hay una versión nueva.")).toBeTruthy();
  // No bloquea nada: la navegación sigue ahí.
  const u = userEvent.setup();
  await u.click(screen.getByRole("button", { name: "Compra" }));
  expect(screen.getByRole("heading", { name: "Compra" })).toBeTruthy();
  await u.click(screen.getByRole("button", { name: "Recargar" }));
  expect(waiting.postMessage).toHaveBeenCalledWith({ tipo: "saltar" });
  c.emitir("controllerchange");
  expect(recargar).toHaveBeenCalledTimes(1);
});
