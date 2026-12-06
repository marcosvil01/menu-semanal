// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../../src/app/App";
import type { Almacen } from "../../src/app/datos/almacen";
import { ESTADO_INICIAL, type EstadoApp } from "../../src/app/datos/estado";
import type { Motor } from "../../src/app/motor/motor";
import { catalogo } from "../fixtures/catalogo";

const motor: Motor = { generar: async () => ({ ok: false, motivo: "error", detalle: "x" }), comparar: async () => [], cerrar() {} };
const ana = { id: "ana", nombre: "Ana", edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] };
const persist = vi.fn(async () => true);

function montar(datos: EstadoApp | undefined) {
  const almacen: Almacen = { leer: async () => datos, escribir: async () => {}, borrar: async () => {} };
  render(<App motor={motor} almacen={almacen} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
}

beforeEach(() => { persist.mockClear(); Object.defineProperty(navigator, "storage", { value: { persist }, configurable: true }); location.hash = ""; });
afterEach(() => { cleanup(); Reflect.deleteProperty(navigator, "storage"); });

test("primera visita: no se pide persistencia (Firefox podría mostrar un aviso) hasta terminar el asistente", async () => {
  montar(undefined);
  await screen.findByText("Paso 1 de 4");
  expect(persist).not.toHaveBeenCalled();
  const u = userEvent.setup();
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Ana");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "34");
  await u.click(screen.getByRole("button", { name: "Añadir persona" }));
  for (let i = 0; i < 3; i++) await u.click(screen.getByRole("button", { name: "Siguiente" }));
  expect(persist).not.toHaveBeenCalled();
  await u.click(screen.getByRole("button", { name: "Crear mi semana" }));
  await screen.findByRole("navigation");
  await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(1));
});

test("al arrancar con un hogar ya hecho se pide una vez", async () => {
  montar({ ...structuredClone(ESTADO_INICIAL), asistenteHecho: true, personas: [ana] });
  await screen.findByRole("navigation");
  await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(1));
});
