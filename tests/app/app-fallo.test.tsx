// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../../src/app/App";
import type { Almacen } from "../../src/app/datos/almacen";
import { ESTADO_INICIAL, type EstadoApp } from "../../src/app/datos/estado";
import type { Motor } from "../../src/app/motor/motor";
import { catalogo } from "../fixtures/catalogo";

vi.mock("../../src/app/pantallas/Semana", () => ({ Semana: (): never => { throw new Error("pantalla rota"); } }));

const motor: Motor = { generar: async () => ({ ok: false, motivo: "error", detalle: "x" }), comparar: async () => [], cerrar() {} };
const ana = { id: "ana", nombre: "Ana", edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] };
const hecho = (): EstadoApp => ({ ...structuredClone(ESTADO_INICIAL), asistenteHecho: true, personas: [ana] });

afterEach(() => { cleanup(); location.hash = ""; });

test("App: si una pantalla lanza al pintar, sale «Algo ha fallado.» con «Recargar página» en vez de una pantalla en blanco", async () => {
  const consola = vi.spyOn(console, "error").mockImplementation(() => {});
  const almacen: Almacen = { leer: async () => hecho(), escribir: async () => {}, borrar: async () => {} };
  render(<App motor={motor} almacen={almacen} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
  expect(await screen.findByText("Algo ha fallado.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Recargar página" })).toBeTruthy();
  expect(screen.getByRole("status")).toBeTruthy(); // la franja de versión, aunque vacía, sigue montada
  consola.mockRestore();
});
