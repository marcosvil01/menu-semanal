// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../../src/app/App";
import type { Almacen } from "../../src/app/datos/almacen";
import { ESTADO_INICIAL, type EstadoApp } from "../../src/app/datos/estado";
import type { Motor } from "../../src/app/motor/motor";
import { catalogo } from "../fixtures/catalogo";
import INDEX from "../../index.html?raw";
import SCRIPT from "../../public/tema.js?raw"; // el script tal cual lo ejecutaría el navegador

const CLARO = "#f7f9fa";
const OSCURO = "#1f3038";

const metas = () => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
const colores = () => metas().map((m) => [m.getAttribute("media"), m.content]);
const ESCRITO = [["(prefers-color-scheme: light)", CLARO], ["(prefers-color-scheme: dark)", OSCURO]];
const ejecutarScript = () => new Function(SCRIPT)();

beforeEach(() => {
  localStorage.clear();
  location.hash = "";
  document.head.innerHTML = ESCRITO.map(([media, c]) => `<meta name="theme-color" media="${media}" content="${c}">`).join("");
});
afterEach(() => { cleanup(); delete document.documentElement.dataset.tema; vi.restoreAllMocks(); });

test("index.html: tema.js es un script externo síncrono, en el head y antes de cualquier CSS; los theme-color llevan media", () => {
  expect(INDEX).toMatch(/<script src="\/tema\.js"><\/script>/);
  expect(INDEX.indexOf('src="/tema.js"')).toBeLessThan(INDEX.indexOf('src="/src/app/main.tsx"'));
  expect(INDEX.indexOf('src="/tema.js"')).toBeLessThan(INDEX.indexOf("</head>"));
  expect(INDEX).toContain('<meta name="theme-color" content="#f7f9fa" media="(prefers-color-scheme: light)" />');
  expect(INDEX).toContain('<meta name="theme-color" content="#1f3038" media="(prefers-color-scheme: dark)" />');
});

test("tema.js: con «oscuro» guardado pone data-tema y los dos theme-color al fondo oscuro", () => {
  localStorage.setItem("menu-tema", "oscuro");
  ejecutarScript();
  expect(document.documentElement.dataset.tema).toBe("oscuro");
  expect(colores()).toEqual([[ESCRITO[0]![0], OSCURO], [ESCRITO[1]![0], OSCURO]]);
});

test("tema.js: con «claro» guardado pone data-tema y los dos theme-color al fondo claro", () => {
  localStorage.setItem("menu-tema", "claro");
  ejecutarScript();
  expect(document.documentElement.dataset.tema).toBe("claro");
  expect(metas().map((m) => m.content)).toEqual([CLARO, CLARO]);
});

test("tema.js: sin clave o con un valor raro no toca nada", () => {
  ejecutarScript();
  expect(document.documentElement.dataset.tema).toBeUndefined();
  localStorage.setItem("menu-tema", "sistema");
  ejecutarScript();
  localStorage.setItem("menu-tema", "<script>");
  ejecutarScript();
  expect(document.documentElement.dataset.tema).toBeUndefined();
  expect(colores()).toEqual(ESCRITO);
});

test("tema.js: si localStorage falla, no lanza", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("bloqueado"); });
  expect(ejecutarScript).not.toThrow();
  expect(document.documentElement.dataset.tema).toBeUndefined();
});

const motor: Motor = { generar: async () => ({ ok: false, motivo: "error", detalle: "x" }), comparar: async () => [], cerrar() {} };
const hecho = (tema: EstadoApp["ajustes"]["tema"]): EstadoApp => {
  const e = structuredClone(ESTADO_INICIAL);
  return { ...e, asistenteHecho: true, ajustes: { ...e.ajustes, tema }, personas: [{ id: "ana", nombre: "Ana", edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] }] };
};
function preparar(estado: EstadoApp) {
  const almacen: Almacen = { leer: async () => estado, escribir: async () => {}, borrar: async () => {} };
  render(<App motor={motor} almacen={almacen} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
  return userEvent.setup();
}

test("al cargar el estado, el tema guardado se refleja en localStorage y en los theme-color", async () => {
  preparar(hecho("oscuro"));
  await screen.findByRole("navigation");
  // aplicarTema corre en un useEffect pasivo: findBy resuelve en cuanto aparece la navegación y el efecto puede llegar después.
  await waitFor(() => {
    expect(localStorage.getItem("menu-tema")).toBe("oscuro");
    expect(metas().map((m) => m.content)).toEqual([OSCURO, OSCURO]);
  });
});

test("cada cambio de tema en Más escribe o quita la clave y mueve los theme-color; Sistema los devuelve a su media", async () => {
  const u = preparar(hecho("sistema"));
  await screen.findByRole("navigation");
  expect(localStorage.getItem("menu-tema")).toBeNull();
  expect(colores()).toEqual(ESCRITO);
  await u.click(screen.getByRole("button", { name: "Más" }));
  await u.click(screen.getByRole("radio", { name: "Oscuro" }));
  expect(localStorage.getItem("menu-tema")).toBe("oscuro");
  expect(metas().map((m) => m.content)).toEqual([OSCURO, OSCURO]);
  await u.click(screen.getByRole("radio", { name: "Claro" }));
  expect(localStorage.getItem("menu-tema")).toBe("claro");
  expect(metas().map((m) => m.content)).toEqual([CLARO, CLARO]);
  await u.click(screen.getByRole("radio", { name: "Sistema" }));
  expect(localStorage.getItem("menu-tema")).toBeNull();
  expect(colores()).toEqual(ESCRITO);
});

test("Borrar todos mis datos quita la clave del tema", async () => {
  const u = preparar(hecho("oscuro"));
  await screen.findByRole("navigation");
  await waitFor(() => expect(localStorage.getItem("menu-tema")).toBe("oscuro")); // lo escribe un useEffect pasivo
  await u.click(screen.getByRole("button", { name: "Más" }));
  await u.click(screen.getByRole("button", { name: "Borrar todos mis datos" }));
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sí, borrar todo" }));
  await screen.findByText("Paso 1 de 4");
  // El espejo del tema (public/tema.js) también es un dato del usuario: lo quita el efecto del tema al volver a «sistema» tras el borrado,
  // igual que devuelve los theme-color a su media. Es un efecto pasivo: puede llegar después del findBy.
  await waitFor(() => {
    expect(localStorage.getItem("menu-tema")).toBeNull();
    expect(colores()).toEqual(ESCRITO);
  });
});

test("si localStorage no deja escribir, la app sigue con el tema", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("lleno"); });
  preparar(hecho("oscuro"));
  await screen.findByRole("navigation");
  await waitFor(() => expect(document.documentElement.dataset.tema).toBe("oscuro")); // lo pone un useEffect pasivo
});
