// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { App } from "../../src/app/App";
import type { Almacen } from "../../src/app/datos/almacen";
import { ESTADO_INICIAL } from "../../src/app/datos/estado";
import type { Motor } from "../../src/app/motor/motor";
import { catalogo } from "../fixtures/catalogo";

const motor: Motor = { generar: async () => ({ ok: false, motivo: "error", detalle: "x" }), comparar: async () => [], cerrar() {} };
const almacenCon = (datos: unknown): Almacen => ({ leer: async () => datos, escribir: async () => {}, borrar: async () => {} });
const hecho = { ...structuredClone(ESTADO_INICIAL), asistenteHecho: true, personas: [{ id: "ana", nombre: "Ana", edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] }] };

test("la navegación inferior tiene Semana, Compra y Más, con Semana activa", async () => {
  render(<App motor={motor} almacen={almacenCon(hecho)} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
  expect(screen.getByText("Cargando…")).toBeTruthy();
  const nav = await screen.findByRole("navigation");
  expect([...nav.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Semana", "Compra", "Más"]);
  expect(screen.getByRole("button", { name: "Semana" }).getAttribute("aria-current")).toBe("page");
  expect(screen.getByRole("button", { name: "Compra" }).getAttribute("aria-current")).toBeNull();
  expect(screen.getByRole("button", { name: "Crear la semana" })).toBeTruthy();
});

test("sin asistente hecho se muestra el asistente", async () => {
  render(<App motor={motor} almacen={almacenCon(undefined)} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
  expect(await screen.findByText("Paso 1 de 4")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("si el almacén no se puede leer, se empieza de cero con aviso", async () => {
  const almacen = { ...almacenCon(undefined), leer: async () => { throw new Error("sin IndexedDB"); } };
  render(<App motor={motor} almacen={almacen} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
  expect(await screen.findByText("No se han podido leer tus datos guardados; empezamos de cero.")).toBeTruthy();
  expect(screen.getByText("Paso 1 de 4")).toBeTruthy();
});

test("los avisos de lectura se pueden cerrar con Entendido", async () => {
  render(<App motor={motor} almacen={almacenCon({ ...hecho, ajustes: { presupuesto: -5 } })} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
  expect(await screen.findByText("Se ha ignorado el presupuesto guardado porque era negativo.")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Entendido" }));
  expect(screen.queryByRole("alert")).toBeNull();
});

test("si el catálogo falla, avisa y Reintentar vuelve a cargarlo", async () => {
  const cargar = vi.fn().mockRejectedValueOnce(new Error("sin red")).mockResolvedValue(catalogo);
  render(<App motor={motor} almacen={almacenCon(hecho)} cargarCatalogo={cargar} hoy="2026-12-06" />);
  expect(await screen.findByText("No se ha podido cargar el catálogo.")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(await screen.findByRole("navigation")).toBeTruthy();
  expect(cargar).toHaveBeenCalledTimes(2);
});

test("el contenido y la navegación se limitan a un ancho cómodo en pantallas grandes", async () => {
  render(<App motor={motor} almacen={almacenCon(hecho)} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
  const nav = await screen.findByRole("navigation");
  expect(document.querySelector("main")!.className).toContain("max-w-2xl");
  expect(nav.firstElementChild!.className).toContain("max-w-2xl");
});

test("index.html declara un icono propio (si no, el navegador pide favicon.ico y da 404)", async () => {
  const { readFileSync } = await import("node:fs");
  expect(readFileSync("index.html", "utf8")).toContain('<link rel="icon" href="/icono.svg" type="image/svg+xml" />');
  expect(readFileSync("public/icono.svg", "utf8")).toContain("<svg");
});
