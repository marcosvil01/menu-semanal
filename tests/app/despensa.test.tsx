// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../../src/app/App";
import type { Almacen } from "../../src/app/datos/almacen";
import { leerCantidad } from "../../src/app/datos/despensa";
import { entradaDesdeEstado } from "../../src/app/datos/entrada";
import { ESTADO_INICIAL, validarEstado, type EstadoApp } from "../../src/app/datos/estado";
import { ProveedorApp } from "../../src/app/estado/contexto";
import type { Motor } from "../../src/app/motor/motor";
import { Despensa } from "../../src/app/pantallas/Despensa";
import { Mas } from "../../src/app/pantallas/Mas";
import { catalogo } from "../fixtures/catalogo";

const motor: Motor = { generar: async () => ({ ok: false, motivo: "error", detalle: "x" }), comparar: async () => [], cerrar() {} };
const ana = { id: "ana", nombre: "Ana", edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] };
const hecho = (extra: Partial<EstadoApp> = {}): EstadoApp => ({ ...structuredClone(ESTADO_INICIAL), asistenteHecho: true, personas: [ana], ...extra });

function preparar(inicial: EstadoApp, onVolver = () => {}) {
  const escribir = vi.fn(async (_: EstadoApp) => {});
  const almacen: Almacen = { leer: async () => undefined, escribir, borrar: async () => {} };
  render(<ProveedorApp motor={motor} almacen={almacen} cat={catalogo} hoy="2026-12-06" inicial={inicial}><Despensa onVolver={onVolver} /></ProveedorApp>);
  return { escribir, u: userEvent.setup(), ultimo: () => escribir.mock.calls.at(-1)![0] };
}

afterEach(() => { cleanup(); location.hash = ""; });

test("el título avisa de que los cambios cuentan la próxima vez y Volver llama a onVolver", async () => {
  const onVolver = vi.fn();
  const { u } = preparar(hecho(), onVolver);
  expect(screen.getByRole("heading", { level: 1, name: "Despensa" })).toBeTruthy();
  expect(screen.getByText("Los cambios cuentan la próxima vez que generes la semana.")).toBeTruthy();
  await u.click(screen.getByRole("button", { name: "Volver" }));
  expect(onVolver).toHaveBeenCalledTimes(1);
});

test("añadir «Lentejas» 500 lo guarda en la despensa y no toca la semana", async () => {
  const semana = { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi" as const], fijadas: {}, fuera: [], tachados: [], comprada: false, resultado: { ok: true as const, comidas: [], compra: [], euros: 0, costeIncompleto: false, avisos: [] } };
  const { u, ultimo } = preparar(hecho({ semana }));
  await u.type(screen.getByRole("combobox", { name: "Ingrediente" }), "Lentejas");
  await u.type(screen.getByRole("textbox", { name: "Cantidad (g)" }), "500");
  await u.click(screen.getByRole("button", { name: "Añadir" }));
  expect(ultimo().despensa.lentejas).toBe(500);
  expect(ultimo().semana).toEqual(semana);
  const seccion = screen.getByRole("heading", { level: 2, name: "Legumbres, arroz y pasta" }).closest("section")!;
  expect(within(seccion).getByText("Lentejas")).toBeTruthy();
  expect((screen.getByRole("combobox", { name: "Ingrediente" }) as HTMLInputElement).value).toBe("");
});

test("añadir con un ingrediente que no existe, uno repetido o una cantidad inválida da error y no guarda", async () => {
  const { u, escribir } = preparar(hecho({ despensa: { lentejas: 500 } }));
  const ingrediente = screen.getByRole("combobox", { name: "Ingrediente" });
  await u.type(ingrediente, "Unicornio");
  await u.click(screen.getByRole("button", { name: "Añadir" }));
  expect(screen.getByRole("alert").textContent).toBe("Elige un ingrediente de la lista.");
  await u.clear(ingrediente);
  await u.type(ingrediente, "lentejas");
  await u.click(screen.getByRole("button", { name: "Añadir" }));
  expect(screen.getByRole("alert").textContent).toBe("Ya lo tienes: cambia su cantidad en la lista.");
  await u.clear(ingrediente);
  await u.type(ingrediente, "Huevo");
  await u.type(screen.getByRole("textbox", { name: "Cantidad (ud)" }), "2,5");
  await u.click(screen.getByRole("button", { name: "Añadir" }));
  expect(screen.getByRole("alert").textContent).toBe("Escribe un número entero de 0 o más.");
  expect(escribir).not.toHaveBeenCalled();
});

test("el datalist ofrece los ingredientes que aún no están en la despensa", () => {
  preparar(hecho({ despensa: { lentejas: 500 } }));
  const valores = [...document.querySelectorAll("#ingredientes-despensa option")].map((o) => (o as HTMLOptionElement).value);
  expect(valores).toContain("Garbanzos");
  expect(valores).not.toContain("Lentejas");
});

test("cambiar la cantidad acepta coma y se guarda al salir del campo; 0 quita la entrada", async () => {
  const { u, ultimo } = preparar(hecho({ despensa: { lentejas: 500 } }));
  const campo = screen.getByRole("textbox", { name: "Cantidad (g) de Lentejas" });
  await u.clear(campo);
  await u.type(campo, "250,5{Enter}");
  expect(ultimo().despensa).toEqual({ lentejas: 250.5 });
  await u.clear(campo);
  await u.type(campo, "0");
  await u.tab();
  expect(ultimo().despensa).toEqual({});
  expect(screen.queryByRole("textbox", { name: "Cantidad (g) de Lentejas" })).toBeNull();
});

test("una cantidad inválida da error bajo el campo y no se guarda", async () => {
  const { u, escribir } = preparar(hecho({ despensa: { lentejas: 500, huevo: 6 } }));
  const campo = screen.getByRole("textbox", { name: "Cantidad (g) de Lentejas" });
  await u.clear(campo);
  await u.type(campo, "mucho");
  await u.tab();
  expect(screen.getByRole("alert").textContent).toBe("Escribe un número de 0 o más.");
  expect(campo.getAttribute("aria-invalid")).toBe("true");
  await u.clear(campo);
  await u.type(campo, "-3");
  await u.tab();
  expect(screen.getByRole("alert").textContent).toBe("Escribe un número de 0 o más.");
  const huevos = screen.getByRole("textbox", { name: "Cantidad (ud) de Huevo" });
  await u.clear(huevos);
  await u.type(huevos, "1,5");
  await u.tab();
  expect(screen.getAllByRole("alert").map((a) => a.textContent)).toContain("Escribe un número entero de 0 o más.");
  expect(escribir).not.toHaveBeenCalled();
});

test("leerCantidad: coma o punto, ≥ 0, sin decimales en ud", () => {
  expect(leerCantidad("1,5", "g")).toEqual({ n: 1.5 });
  expect(leerCantidad(" 2.25 ", "ml")).toEqual({ n: 2.25 });
  expect(leerCantidad("0", "ud")).toEqual({ n: 0 });
  expect(leerCantidad("3", "ud")).toEqual({ n: 3 });
  for (const malo of ["", "abc", "-1", "1,5", "1e3", "1,2,3"]) expect(leerCantidad(malo, "ud")).toHaveProperty("error");
  expect(leerCantidad("9".repeat(400), "g")).toEqual({ error: "Ese número es demasiado grande." });
  expect(leerCantidad("1.000", "g")).toEqual({ n: 1000 }); // punto de miles
  expect(leerCantidad("1.000", "ud")).toEqual({ n: 1000 });
  expect(leerCantidad("1.5", "ud")).toEqual({ error: "Escribe un número entero de 0 o más." });
});

test("«Caduca pronto» llega a la entrada del generador", async () => {
  const { u, ultimo } = preparar(hecho({ despensa: { lentejas: 500 } }));
  await u.click(screen.getByRole("checkbox", { name: "Caduca pronto: Lentejas" }));
  expect(ultimo().caducaPronto).toEqual(["lentejas"]);
  expect(entradaDesdeEstado(ultimo(), catalogo, "2026-12-06", ["aldi"]).caducaPronto).toEqual(["lentejas"]);
  await u.click(screen.getByRole("checkbox", { name: "Caduca pronto: Lentejas" }));
  expect(ultimo().caducaPronto).toEqual([]);
});

test("quitar un ingrediente o bajarlo a 0 limpia su «caduca pronto»", async () => {
  const { u, ultimo } = preparar(hecho({ despensa: { lentejas: 500, huevo: 6 }, caducaPronto: ["lentejas", "huevo"] }));
  await u.click(screen.getByRole("button", { name: "Quitar Lentejas" }));
  expect(ultimo().despensa).toEqual({ huevo: 6 });
  expect(ultimo().caducaPronto).toEqual(["huevo"]);
  const huevos = screen.getByRole("textbox", { name: "Cantidad (ud) de Huevo" });
  await u.clear(huevos);
  await u.type(huevos, "0{Enter}");
  expect(ultimo().despensa).toEqual({});
  expect(ultimo().caducaPronto).toEqual([]);
});

test("básicos: apagar «Sal» deja despensa.sal === 0 (el núcleo la comprará); encenderlo quita la entrada", async () => {
  const { u, ultimo } = preparar(hecho({ caducaPronto: [] }));
  const sal = screen.getByRole("switch", { name: "Doy por tenido: Sal" }) as HTMLInputElement;
  expect(sal.checked).toBe(true);
  expect(screen.queryByRole("switch", { name: "Doy por tenido: Cebolla" })).toBeNull(); // no es básico
  await u.click(sal);
  expect(ultimo().despensa.sal).toBe(0);
  expect((screen.getByRole("switch", { name: "Doy por tenido: Sal" }) as HTMLInputElement).checked).toBe(false);
  expect(screen.queryByRole("textbox", { name: /Cantidad \(g\) de Sal/ })).toBeNull(); // 0 no aparece en la lista
  await u.click(screen.getByRole("switch", { name: "Doy por tenido: Sal" }));
  expect("sal" in ultimo().despensa).toBe(false);
});

test("apagar un básico que tenía cantidad y «caduca pronto» limpia el aviso", async () => {
  const { u, ultimo } = preparar(hecho({ despensa: { sal: 300 }, caducaPronto: ["sal"] }));
  await u.click(screen.getByRole("switch", { name: "Doy por tenido: Sal" }));
  expect(ultimo().despensa).toEqual({ sal: 0 });
  expect(ultimo().caducaPronto).toEqual([]);
});

test("validarEstado: caducaPronto solo conserva ids del catálogo, sin repetir y con algo en la despensa", () => {
  const base = { ...hecho({ despensa: { lentejas: 500, huevo: 0, sal: 0 } }) };
  const ok = (c: unknown) => validarEstado({ ...base, caducaPronto: c }, catalogo);
  expect(ok(["lentejas", "lentejas", "fantasma", "huevo", "cebolla", 7]).estado.caducaPronto).toEqual(["lentejas"]);
  expect(ok(["lentejas"]).errores).toEqual([]);
  for (const raro of [undefined, null, "lentejas", { 0: "lentejas" }]) {
    const r = ok(raro);
    expect(r.estado.caducaPronto).toEqual([]);
    expect(r.errores).toEqual([]);
  }
  expect(ok(["__proto__", "constructor"]).estado.caducaPronto).toEqual([]);
});

test("Más lleva un enlace a Despensa", () => {
  const almacen: Almacen = { leer: async () => undefined, escribir: async () => {}, borrar: async () => {} };
  render(<ProveedorApp motor={motor} almacen={almacen} cat={catalogo} hoy="2026-12-06" inicial={hecho()}><Mas onEditar={() => {}} onBorrar={async () => {}} /></ProveedorApp>);
  expect(screen.getByRole("link", { name: "Despensa" }).getAttribute("href")).toBe("#mas/despensa");
});

test("la ruta #mas/despensa marca Más, no repite el h1 de Más y Volver lleva a #mas", async () => {
  location.hash = "#mas/despensa";
  const almacen: Almacen = { leer: async () => hecho({ despensa: { lentejas: 500 } }), escribir: async () => {}, borrar: async () => {} };
  render(<App motor={motor} almacen={almacen} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
  const u = userEvent.setup();
  await screen.findByRole("heading", { level: 1, name: "Despensa" });
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Más" }).getAttribute("aria-current")).toBe("page");
  await u.click(screen.getByRole("button", { name: "Volver" }));
  expect(location.hash).toBe("#mas");
  expect(await screen.findByRole("heading", { level: 1, name: "Más" })).toBeTruthy();
  await u.click(screen.getByRole("link", { name: "Despensa" }));
  await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "Despensa" })).toBeTruthy());
  expect(screen.getByRole("button", { name: "Más" }).getAttribute("aria-current")).toBe("page");
});

test("un básico a 0 o con «Quitar» queda en despensa 0 (se compra); un no básico se borra", async () => {
  const { u, ultimo } = preparar(hecho({ despensa: { sal: 300, aceite_oliva: 100, lentejas: 500 }, caducaPronto: ["sal", "lentejas"] }));
  const campo = screen.getByRole("textbox", { name: "Cantidad (g) de Sal" });
  await u.clear(campo);
  await u.type(campo, "0{Enter}");
  expect(ultimo().despensa.sal).toBe(0);
  expect(ultimo().caducaPronto).toEqual(["lentejas"]);
  expect(screen.queryByRole("textbox", { name: "Cantidad (g) de Sal" })).toBeNull(); // la fila desaparece
  expect((screen.getByRole("switch", { name: "Doy por tenido: Sal" }) as HTMLInputElement).checked).toBe(false);
  await u.click(screen.getByRole("button", { name: "Quitar Aceite de oliva" }));
  expect(ultimo().despensa.aceite_oliva).toBe(0);
  expect((screen.getByRole("switch", { name: "Doy por tenido: Aceite de oliva" }) as HTMLInputElement).checked).toBe(false);
  await u.click(screen.getByRole("button", { name: "Quitar Lentejas" }));
  expect("lentejas" in ultimo().despensa).toBe(false);
});

test("salir del campo sin cambios no hace nada: una cantidad con decimales en ud no da error", async () => {
  const { u, escribir } = preparar(hecho({ despensa: { huevo: 4.6 } }));
  const campo = screen.getByRole("textbox", { name: "Cantidad (ud) de Huevo" }) as HTMLInputElement;
  expect(campo.value).toBe("4,6");
  await u.click(campo);
  await u.tab();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(escribir).not.toHaveBeenCalled();
});

test("el buscador encuentra el ingrediente sin tildes y en mayúsculas", async () => {
  const { u, ultimo } = preparar(hecho());
  await u.type(screen.getByRole("combobox", { name: "Ingrediente" }), "CALABACIN");
  await u.type(screen.getByRole("textbox", { name: "Cantidad (g)" }), "200");
  await u.click(screen.getByRole("button", { name: "Añadir" }));
  expect(ultimo().despensa.calabacin).toBe(200);
});
