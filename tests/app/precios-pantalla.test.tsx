// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../../src/app/App";
import type { Almacen } from "../../src/app/datos/almacen";
import { ESTADO_INICIAL, type EstadoApp } from "../../src/app/datos/estado";
import { ProveedorApp } from "../../src/app/estado/contexto";
import type { Motor } from "../../src/app/motor/motor";
import { Mas } from "../../src/app/pantallas/Mas";
import { Precios } from "../../src/app/pantallas/Precios";
import { crearArchivoPrecios } from "../../src/core";
import { catalogo } from "../fixtures/catalogo";

const motor: Motor = { generar: async () => ({ ok: false, motivo: "error", detalle: "x" }), comparar: async () => [], cerrar() {} };
const ana = { id: "ana", nombre: "Ana", edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] };
const hecho = (extra: Partial<EstadoApp> = {}): EstadoApp => {
  const e = { ...structuredClone(ESTADO_INICIAL), asistenteHecho: true, personas: [ana], ...extra };
  e.ajustes = { ...e.ajustes, cadenas: ["aldi", "carrefour"], modoSupers: "hasta2", ...extra.ajustes };
  return e;
};

function preparar(inicial: EstadoApp, onVolver = () => {}) {
  const escribir = vi.fn(async (_: EstadoApp) => {});
  const almacen: Almacen = { leer: async () => undefined, escribir, borrar: async () => {} };
  render(<ProveedorApp motor={motor} almacen={almacen} cat={catalogo} hoy="2026-12-06" inicial={inicial}><Precios onVolver={onVolver} /></ProveedorApp>);
  return { escribir, u: userEvent.setup(), ultimo: () => escribir.mock.calls.at(-1)![0] };
}
const buscar = (u: ReturnType<typeof userEvent.setup>, nombre: string) => u.type(screen.getByRole("combobox", { name: "Ingrediente" }), nombre);
const fila = (cadena: string) => screen.getByRole("heading", { level: 3, name: cadena }).closest("li")!;
const archivo = (texto: string) => new File([texto], "precios.json", { type: "application/json" });
const valido = JSON.stringify(crearArchivoPrecios([
  { producto: "aldi-lentejas-500", euros: 1.7, fecha: "2026-12-04" }, { producto: "carrefour-lentejas-500", euros: 2, fecha: "2026-12-05" },
], "2026-12-05"));

afterEach(() => { cleanup(); location.hash = ""; });

test("título, aviso fijo y Volver", async () => {
  const onVolver = vi.fn();
  const { u } = preparar(hecho(), onVolver);
  expect(screen.getByRole("heading", { level: 1, name: "Precios" })).toBeTruthy();
  expect(screen.getByText("Precio online; en tienda puede cambiar.")).toBeTruthy();
  await u.click(screen.getByRole("button", { name: "Volver" }));
  expect(onVolver).toHaveBeenCalledTimes(1);
});

test("sin ingrediente elegido no hay cadenas; con uno, cada cadena de los ajustes con su fuente", async () => {
  const { u } = preparar(hecho({ preciosPersonales: [{ producto: "aldi-lentejas-500", euros: 1.7, fecha: "2026-12-05" }, { producto: "carrefour-pan_sin_gluten-300", euros: 2.7, fecha: "2026-12-05" }] }));
  expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
  await buscar(u, "LENTEJAS");
  expect(fila("Aldi").textContent).toContain("1,70 € / 500 g · leído el 05/12");
  expect(fila("Carrefour").textContent).toContain("sin precio");
  await u.clear(screen.getByRole("combobox", { name: "Ingrediente" }));
  await buscar(u, "gambas");
  expect(fila("Aldi").textContent).toContain("6,50 € / 250 g · orientativo");
  await u.clear(screen.getByRole("combobox", { name: "Ingrediente" }));
  await buscar(u, "pan sin gluten"); // aldi no lo vende: estimado con el de carrefour
  expect(fila("Aldi").textContent).toContain("· estimado");
  expect(fila("Carrefour").textContent).toContain("2,70 € / 300 g · leído el 05/12");
});

test("un precio de hace más de 3 semanas sale como antiguo", async () => {
  const { u } = preparar(hecho({ preciosPersonales: [{ producto: "aldi-lentejas-500", euros: 1.7, fecha: "2026-10-01" }] }));
  await buscar(u, "lentejas");
  expect(fila("Aldi").textContent).toContain("leído el 01/10 (antiguo)");
});

test("corregir guarda tu precio con la fecha de hoy y deja «Quitar mi precio»", async () => {
  const { u, ultimo } = preparar(hecho());
  await buscar(u, "Lentejas");
  expect(within(fila("Aldi")).queryByRole("button", { name: /Quitar mi precio/ })).toBeNull();
  await u.click(within(fila("Aldi")).getByRole("button", { name: "Corregir precio de Lentejas en Aldi" }));
  await u.type(screen.getByRole("textbox", { name: "Precio (€)" }), "1,35");
  await u.type(screen.getByRole("textbox", { name: "Cantidad del envase (g)" }), "500");
  await u.click(screen.getByRole("button", { name: "Guardar" }));
  expect(ultimo().preciosUsuario).toEqual([{ cadena: "aldi", ingrediente: "lentejas", euros: 1.35, cantidad: 500, fecha: "2026-12-06" }]);
  expect(screen.queryByRole("textbox", { name: "Precio (€)" })).toBeNull();
  expect(fila("Aldi").textContent).toContain("1,35 € / 500 g · precio tuyo");
  await u.click(within(fila("Aldi")).getByRole("button", { name: "Quitar mi precio de Lentejas en Aldi" }));
  expect(ultimo().preciosUsuario).toEqual([]);
  expect(fila("Aldi").textContent).not.toContain("precio tuyo");
});

test("los errores salen bajo cada campo y no se guarda nada", async () => {
  const { u, escribir } = preparar(hecho());
  await buscar(u, "Huevo");
  await u.click(within(fila("Aldi")).getByRole("button", { name: /Corregir/ }));
  await u.type(screen.getByRole("textbox", { name: "Precio (€)" }), "1,355");
  await u.type(screen.getByRole("textbox", { name: "Cantidad del envase (ud)" }), "2,5");
  await u.click(screen.getByRole("button", { name: "Guardar" }));
  const alertas = screen.getAllByRole("alert").map((a) => a.textContent);
  expect(alertas).toEqual(["Escribe un precio válido, como 1,35.", "Escribe un número entero mayor que 0."]);
  expect(screen.getByRole("textbox", { name: "Precio (€)" }).getAttribute("aria-invalid")).toBe("true");
  expect(escribir).not.toHaveBeenCalled();
  await u.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(screen.queryByRole("textbox", { name: "Precio (€)" })).toBeNull();
  expect(document.activeElement).toBe(within(fila("Aldi")).getByRole("button", { name: /Corregir/ }));
});

test("importar un archivo válido sustituye los precios, cuenta y no toca la semana", async () => {
  const semana = { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi" as const], fijadas: {}, fuera: [], tachados: [], comprada: false, resultado: { ok: true as const, comidas: [], compra: [], euros: 0, costeIncompleto: false, avisos: [] } };
  const { u, ultimo } = preparar(hecho({ semana, preciosPersonales: [{ producto: "aldi-pan-400", euros: 9, fecha: "2026-11-01" }] }));
  await u.upload(screen.getByLabelText("Importar archivo de precios"), archivo(valido));
  expect(await screen.findByText("Importados 2 precios (del 05/12).")).toBeTruthy();
  expect(screen.getByText("Los precios nuevos cuentan la próxima vez que generes la semana.")).toBeTruthy();
  expect(ultimo().preciosPersonales.map((p) => p.producto)).toEqual(["aldi-lentejas-500", "carrefour-lentejas-500"]);
  expect(ultimo().semana).toEqual(semana);
});

test("importar con errores: se guardan los buenos y se listan los malos; con JSON roto no se toca nada", async () => {
  const previos = [{ producto: "aldi-pan-400", euros: 9, fecha: "2026-11-01" }];
  const { u, escribir, ultimo } = preparar(hecho({ preciosPersonales: previos }));
  const entrada = screen.getByLabelText("Importar archivo de precios");
  await u.upload(entrada, archivo("{roto"));
  expect(await screen.findByText("No se ha podido leer el archivo.")).toBeTruthy();
  await u.upload(entrada, archivo(JSON.stringify({ formato: "otro", version: 1, precios: [] })));
  expect(await screen.findByText(/no es de precios de menu-semanal/)).toBeTruthy();
  expect(screen.queryByText(/^Importados/)).toBeNull();
  expect(screen.queryByText("Los precios nuevos cuentan la próxima vez que generes la semana.")).toBeNull();
  expect(escribir).not.toHaveBeenCalled();
  await u.upload(entrada, archivo(JSON.stringify({ formato: "menu-semanal/precios", version: 1, generado: "2026-12-05", precios: [{ producto: "aldi-lentejas-500", euros: 1.7, fecha: "2026-12-05" }, { producto: "xx", euros: 1, fecha: "2026-12-05" }] })));
  expect(await screen.findByText("Importado 1 precio (del 05/12).")).toBeTruthy();
  expect(screen.getByText("Entrada 1: producto desconocido")).toBeTruthy();
  expect(ultimo().preciosPersonales).toHaveLength(1);
});

test("un archivo de más de 5 MB se rechaza sin leerlo", async () => {
  const { u, escribir } = preparar(hecho());
  const grande = archivo(valido);
  Object.defineProperty(grande, "size", { value: 6e6 });
  const leer = vi.spyOn(grande, "text");
  await u.upload(screen.getByLabelText("Importar archivo de precios"), grande);
  expect(await screen.findByText("El archivo es demasiado grande.")).toBeTruthy();
  expect(leer).not.toHaveBeenCalled();
  expect(escribir).not.toHaveBeenCalled();
});

test("el bloque del lector explica pnpm precios y enlaza al README", () => {
  preparar(hecho());
  expect(screen.getByText("pnpm precios")).toBeTruthy();
  expect(screen.getByRole("link", { name: "README" }).getAttribute("href")).toBe("https://github.com/marcosvil01/menu-semanal#precios-personales");
  expect(screen.getByLabelText("Importar archivo de precios").getAttribute("accept")).toBe("application/json,.json");
});

test("«Quitar precios importados» pide confirmación y deja la lista vacía", async () => {
  preparar(hecho());
  expect(screen.queryByRole("button", { name: "Quitar precios importados" })).toBeNull();
  cleanup();
  const r = preparar(hecho({ preciosPersonales: [{ producto: "aldi-lentejas-500", euros: 1.7, fecha: "2026-12-05" }] }));
  expect(screen.getByText("Tienes 1 precio importado.")).toBeTruthy();
  await r.u.click(screen.getByRole("button", { name: "Quitar precios importados" }));
  await r.u.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(r.escribir).not.toHaveBeenCalled();
  await r.u.click(screen.getByRole("button", { name: "Quitar precios importados" }));
  const dialogo = screen.getByRole("dialog");
  await r.u.click(within(dialogo).getByRole("button", { name: "Sí, quitar" }));
  expect(r.ultimo().preciosPersonales).toEqual([]);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("Más lleva un enlace a Precios", () => {
  const almacen: Almacen = { leer: async () => undefined, escribir: async () => {}, borrar: async () => {} };
  render(<ProveedorApp motor={motor} almacen={almacen} cat={catalogo} hoy="2026-12-06" inicial={hecho()}><Mas onEditar={() => {}} onBorrar={async () => {}} /></ProveedorApp>);
  expect(screen.getByRole("link", { name: "Precios" }).getAttribute("href")).toBe("#mas/precios");
});

test("la ruta #mas/precios marca Más, no repite el h1 y Volver lleva a #mas; importar quita el aviso de Semana", async () => {
  location.hash = "#mas/precios";
  const almacen: Almacen = { leer: async () => hecho(), escribir: async () => {}, borrar: async () => {} };
  render(<App motor={motor} almacen={almacen} cargarCatalogo={async () => catalogo} hoy="2026-12-06" />);
  const u = userEvent.setup();
  await screen.findByRole("heading", { level: 1, name: "Precios" });
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Más" }).getAttribute("aria-current")).toBe("page");
  await u.upload(screen.getByLabelText("Importar archivo de precios"), archivo(valido));
  await screen.findByText("Importados 2 precios (del 05/12).");
  await u.click(screen.getByRole("button", { name: "Volver" }));
  expect(location.hash).toBe("#mas");
  await u.click(screen.getByRole("button", { name: "Semana" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Semana" }).getAttribute("aria-current")).toBe("page"));
  expect(screen.queryByText(/Precios orientativos/)).toBeNull();
});

test("el foco no salta al abrir otra fila ni al escribir en el buscador; vuelve a «Corregir» solo al Cancelar o Guardar", async () => {
  const { u } = preparar(hecho());
  await buscar(u, "Lentejas");
  await u.click(within(fila("Aldi")).getByRole("button", { name: /Corregir/ }));
  expect(document.activeElement).toBe(within(fila("Aldi")).getByRole("textbox", { name: "Precio (€)" }));
  // Otra fila con la primera abierta: el foco queda en el formulario nuevo, no en «Corregir» de la primera.
  await u.click(within(fila("Carrefour")).getByRole("button", { name: /Corregir/ }));
  expect(document.activeElement).toBe(within(fila("Carrefour")).getByRole("textbox", { name: "Precio (€)" }));
  expect(within(fila("Aldi")).queryByRole("textbox")).toBeNull();
  // Escribir en el buscador cierra el formulario y el foco se queda en el buscador.
  const buscador = screen.getByRole("combobox", { name: "Ingrediente" });
  await u.type(buscador, "s");
  expect(document.activeElement).toBe(buscador);
  expect(screen.queryByRole("textbox", { name: "Precio (€)" })).toBeNull();
  await u.clear(buscador);
  await u.type(buscador, "Lentejas");
  // Cancelar y Guardar devuelven el foco a «Corregir» de esa fila.
  await u.click(within(fila("Aldi")).getByRole("button", { name: /Corregir/ }));
  await u.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(document.activeElement).toBe(within(fila("Aldi")).getByRole("button", { name: /Corregir/ }));
  await u.click(within(fila("Aldi")).getByRole("button", { name: /Corregir/ }));
  await u.type(screen.getByRole("textbox", { name: "Precio (€)" }), "1,35");
  await u.type(screen.getByRole("textbox", { name: "Cantidad del envase (g)" }), "500");
  await u.click(screen.getByRole("button", { name: "Guardar" }));
  expect(document.activeElement).toBe(within(fila("Aldi")).getByRole("button", { name: /Corregir/ }));
});

test("la cantidad del envase explica la unidad, enlazada con aria-describedby", async () => {
  const { u } = preparar(hecho());
  const ayuda = async (nombre: string, unidad: string, texto: string) => {
    await u.clear(screen.getByRole("combobox", { name: "Ingrediente" }));
    await buscar(u, nombre);
    await u.click(within(fila("Aldi")).getByRole("button", { name: /Corregir/ }));
    const campo = screen.getByRole("textbox", { name: `Cantidad del envase (${unidad})` });
    const id = campo.getAttribute("aria-describedby")!.split(" ")[0]!;
    expect(document.getElementById(id)!.textContent).toBe(texto);
  };
  await ayuda("Lentejas", "g", "En gramos, p. ej. 500 para medio kilo.");
  await ayuda("Leche", "ml", "En mililitros, p. ej. 1000 para un litro.");
  await ayuda("Huevo", "ud", "En unidades, p. ej. 12 para una docena.");
});

test("la ayuda del envase va debajo del campo, no encima, y sigue enlazada", async () => {
  const { u } = preparar(hecho());
  await buscar(u, "Lentejas");
  await u.click(within(fila("Aldi")).getByRole("button", { name: /Corregir/ }));
  const campo = screen.getByRole("textbox", { name: "Cantidad del envase (g)" });
  const ayuda = document.getElementById(campo.getAttribute("aria-describedby")!.split(" ")[0]!)!;
  expect(campo.compareDocumentPosition(ayuda) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  // El campo de precio no tiene ayuda y no cambia.
  expect(screen.getByRole("textbox", { name: "Precio (€)" }).getAttribute("aria-describedby")).toBeNull();
});
