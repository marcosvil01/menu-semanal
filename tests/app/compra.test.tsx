// @vitest-environment jsdom
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import type { Almacen } from "../../src/app/datos/almacen";
import { ESTADO_INICIAL, type EstadoApp } from "../../src/app/datos/estado";
import { ProveedorApp, useApp } from "../../src/app/estado/contexto";
import { ErrorMotor, type Motor } from "../../src/app/motor/motor";
import { Compra } from "../../src/app/pantallas/Compra";
import type { ComparacionSuper, Compra as Linea, Oferta } from "../../src/core";
import { catalogo } from "../fixtures/catalogo";

const of = (producto: string, cantidad: number, euros: number): Oferta => ({ producto, cadena: "aldi", cantidad, euros, fuente: "usuario", fecha: "2026-12-01", antiguo: false });
const compra: Linea[] = [
  { ingrediente: "lentejas", necesidad: 700, envases: [{ oferta: of("aldi-lentejas-1000", 1000, 1.5), unidades: 1 }], euros: 1.5, sobrante: 300, sinPrecio: false },
  { ingrediente: "huevo", necesidad: 8, envases: [{ oferta: of("aldi-huevo-12", 12, 2.4), unidades: 1 }], euros: 2.4, sobrante: 4, sinPrecio: false },
];
const estado = (extra: Partial<EstadoApp> = {}): EstadoApp => ({
  ...structuredClone(ESTADO_INICIAL), asistenteHecho: true, ...extra,
  semana: { creada: "2026-12-06", lunes: "2026-11-30", cadenas: ["aldi"], resultado: { ok: true, comidas: [], compra, euros: 3.9, costeIncompleto: false, avisos: [] }, fijadas: {}, fuera: [], tachados: [], comprada: false },
});
const conPrecios = () => estado({ preciosUsuario: [{ cadena: "aldi", ingrediente: "lentejas", euros: 1.5, cantidad: 1000, fecha: "2026-12-01" }] });

function Lanzar() {
  const { generar } = useApp();
  return <button type="button" onClick={() => void generar({})}>Lanzar</button>;
}

function preparar(inicial: EstadoApp, comparar: Motor["comparar"] = async () => [], generar: Motor["generar"] = async () => { throw new Error("no"); }) {
  const motor: Motor = { generar, comparar: vi.fn(comparar), cerrar() {} };
  const escribir = vi.fn(async (_: EstadoApp) => {});
  const alm: Almacen = { leer: async () => undefined, escribir, borrar: async () => {} };
  const vista = (e: EstadoApp) => <ProveedorApp motor={motor} almacen={alm} cat={catalogo} hoy="2026-12-06" inicial={e}><Compra /><Lanzar /></ProveedorApp>;
  const r = render(vista(inicial));
  return { motor, escribir, u: userEvent.setup(), r, vista, ultimo: () => escribir.mock.calls.at(-1)![0] };
}

// userEvent.setup() instala su propio portapapeles: el falso se define después.
afterEach(() => { Reflect.deleteProperty(navigator, "clipboard"); });

test("sin semana solo dice que la crees", () => {
  preparar({ ...estado(), semana: null });
  expect(screen.getByText("Aún no hay semana: créala en Semana.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Copiar lista" })).toBeNull();
});

test("muestra secciones, total y el aviso de precios orientativos cuando la semana los usa", () => {
  preparar(conFuente("orientativo"));
  expect(screen.getByRole("heading", { level: 2, name: "Legumbres, arroz y pasta" })).toBeTruthy();
  expect(screen.getByText("Total: 3,90 € (orientativo)")).toBeTruthy();
  expect(screen.getAllByText(/Precios orientativos/)).toHaveLength(1);
});

test("sin ningún precio en la compra el total dice que faltan los precios, no 0,00 €", () => {
  const sinPrecio: Linea = { ingrediente: "pollo", necesidad: 400, envases: [], euros: null, sobrante: 0, sinPrecio: true };
  const e = estado();
  preparar({ ...e, semana: { ...e.semana!, resultado: { ...e.semana!.resultado, compra: [sinPrecio], euros: 0 } } });
  expect(screen.getByText("Sin precios todavía")).toBeTruthy();
  expect(screen.getByText("1 ingrediente sin precio")).toBeTruthy();
  expect(screen.queryByText("Sin precios: el total no cuenta.")).toBeNull();
  expect(screen.queryByText(/faltan precios/)).toBeNull();
  expect(screen.queryByText(/0,00/)).toBeNull();
});

test("tachar se guarda y se recuerda al volver", async () => {
  const { u, ultimo, r, vista } = preparar(estado());
  await u.click(screen.getByRole("checkbox", { name: /Lentejas 1 kg × 1/ }));
  expect(ultimo().semana!.tachados).toEqual(["lentejas:0"]);
  expect((screen.getByRole("checkbox", { name: /Lentejas/ }) as HTMLInputElement).checked).toBe(true);
  r.unmount();
  render(vista(ultimo()));
  expect((screen.getByRole("checkbox", { name: /Lentejas/ }) as HTMLInputElement).checked).toBe(true);
  expect((screen.getByRole("checkbox", { name: /Huevo/ }) as HTMLInputElement).checked).toBe(false);
  await u.click(screen.getByRole("checkbox", { name: /Lentejas/ }));
  expect(ultimo().semana!.tachados).toEqual([]);
});

test("copiar usa el portapapeles y avisa", async () => {
  const writeText = vi.fn(async () => {});
  const { u } = preparar(estado());
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  await u.click(screen.getByRole("button", { name: "Copiar lista" }));
  expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^Lista de la compra\n\n/));
  expect(await screen.findByText("Lista copiada")).toBeTruthy();
});

test("si no se puede copiar, ofrece el texto a mano", async () => {
  const { u } = preparar(estado());
  Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => { throw new Error("no"); } }, configurable: true });
  await u.click(screen.getByRole("button", { name: "Copiar lista" }));
  expect(await screen.findByText("No se ha podido copiar; selecciona el texto a mano.")).toBeTruthy();
  expect((screen.getByRole("textbox", { name: "Lista de la compra" }) as HTMLTextAreaElement).value).toContain("- Huevo 12 ud × 1");
  expect(screen.queryByText("Lista copiada")).toBeNull();
});

test("imprimir llama a window.print", async () => {
  const print = vi.spyOn(window, "print").mockImplementation(() => {});
  const { u } = preparar(estado());
  await u.click(screen.getByRole("button", { name: "Imprimir" }));
  expect(print).toHaveBeenCalledOnce();
});

test("Ya he comprado pide confirmar: cancelar no cambia nada, confirmar suma a la despensa", async () => {
  const { u, escribir, ultimo } = preparar(estado());
  await u.click(screen.getByRole("button", { name: "Ya he comprado" }));
  const dialogo = screen.getByRole("dialog");
  await u.click(within(dialogo).getByRole("button", { name: "Cancelar" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(escribir).not.toHaveBeenCalled();
  await u.click(screen.getByRole("button", { name: "Ya he comprado" }));
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sí, ya lo he comprado" }));
  expect(ultimo().despensa).toEqual({ lentejas: 300, huevo: 4 });
  expect(ultimo().semana!.comprada).toBe(true);
  expect(screen.queryByRole("button", { name: "Ya he comprado" })).toBeNull();
});

test("sin precios reales, comparar está desactivado y lo explica", () => {
  const { motor } = preparar(estado());
  expect((screen.getByRole("button", { name: "Comparar súpers" }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText("Sin precios reales la comparación no es fiable.")).toBeTruthy();
  expect(motor.comparar).not.toHaveBeenCalled();
});

test("comparar muestra una fila por súper y por par, y los fallos", async () => {
  const filas: ComparacionSuper[] = [
    { cadenas: ["aldi"], resultado: { ok: true, comidas: [], compra: [], euros: 57.1, costeIncompleto: false, avisos: [] } },
    { cadenas: ["aldi", "carrefour"], resultado: { ok: true, comidas: [], compra: [], euros: 52, costeIncompleto: true, avisos: [] } },
    { cadenas: ["lidl"], resultado: { ok: false, motivo: "presupuesto", minimo: 70 } },
    { cadenas: ["dia"], resultado: { ok: false, motivo: "error", detalle: "x" } },
  ];
  let sale!: (f: ComparacionSuper[]) => void;
  const { u, motor } = preparar(conPrecios(), () => new Promise((ok) => { sale = ok; }));
  await u.click(screen.getByRole("button", { name: "Comparar súpers" }));
  expect(screen.getByText("Comparando súpers…")).toBeTruthy();
  const [entrada, cadenas, modo] = (motor.comparar as ReturnType<typeof vi.fn>).mock.calls[0]!;
  expect("cadenas" in entrada).toBe(false);
  expect([cadenas, modo]).toEqual([["aldi"], "uno"]);
  sale(filas);
  expect(await screen.findByText("Aldi · 57,10 €")).toBeTruthy();
  expect(screen.getByText("Aldi + Carrefour · 52,00 € · coste incompleto")).toBeTruthy();
  expect(screen.getByText("Lidl · no llega")).toBeTruthy();
  expect(screen.getByText("Dia · no hay menú posible")).toBeTruthy();
});

test("si comparar falla, avisa y Reintentar vuelve a probar", async () => {
  const { u, motor } = preparar(conPrecios(), async () => { throw new Error("x"); });
  await u.click(screen.getByRole("button", { name: "Comparar súpers" }));
  expect(await screen.findByText("No se ha podido comparar.")).toBeTruthy();
  await u.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(motor.comparar).toHaveBeenCalledTimes(2);
});

test("un fallo de comparar libera el cerrojo y el botón: se puede generar y volver a comparar", async () => {
  const generar = vi.fn(async () => ({ ok: false as const, motivo: "error" as const, detalle: "x" }));
  const { u, motor } = preparar(conPrecios(), async () => { throw new Error("x"); }, generar);
  const comparar = () => screen.getByRole("button", { name: "Comparar súpers" }) as HTMLButtonElement;
  await u.click(comparar());
  await screen.findByText("No se ha podido comparar.");
  expect(comparar().disabled).toBe(false);
  expect(screen.queryByText("Comparando súpers…")).toBeNull();
  await u.click(screen.getByRole("button", { name: "Lanzar" }));
  expect(generar).toHaveBeenCalledOnce(); // el cerrojo no se quedó cogido
  await u.click(comparar());
  expect(motor.comparar).toHaveBeenCalledTimes(2);
});

test("mientras se genera la semana, comparar está desactivado", async () => {
  let acaba!: () => void;
  const { u } = preparar(conPrecios(), async () => [], () => new Promise((ok) => { acaba = () => ok({ ok: false, motivo: "error", detalle: "x" }); }));
  const boton = () => screen.getByRole("button", { name: "Comparar súpers" }) as HTMLButtonElement;
  expect(boton().disabled).toBe(false);
  await u.click(screen.getByRole("button", { name: "Lanzar" }));
  expect(boton().disabled).toBe(true);
  acaba();
  await vi.waitFor(() => expect(boton().disabled).toBe(false));
});

test("tras confirmar la compra, el foco va al aviso de compra hecha", async () => {
  const { u } = preparar(estado());
  await u.click(screen.getByRole("button", { name: "Ya he comprado" }));
  await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sí, ya lo he comprado" }));
  expect(document.activeElement).toBe(screen.getByText(/^Compra hecha/));
});

test("los avisos de estado existen en el DOM antes de tener texto", async () => {
  const { u } = preparar(conPrecios(), () => new Promise(() => {}));
  const vacios = () => screen.getAllByRole("status").filter((s) => s.textContent === "");
  expect(vacios()).toHaveLength(2); // copiar y comparar
  await u.click(screen.getByRole("button", { name: "Comparar súpers" }));
  const comparando = screen.getByText("Comparando súpers…");
  expect(comparando.getAttribute("role")).toBe("status");
  expect(vacios()).toHaveLength(1);
});

test("con dos súpers la lista se agrupa por súper y por sección, y el texto copiado igual", async () => {
  const writeText = vi.fn(async () => {});
  const e = estado();
  const deCarrefour: Linea = { ...compra[1]!, envases: [{ oferta: { ...compra[1]!.envases[0]!.oferta, cadena: "carrefour" }, unidades: 1 }] };
  const { u } = preparar({ ...e, semana: { ...e.semana!, cadenas: ["aldi", "carrefour"], resultado: { ...e.semana!.resultado, compra: [compra[0]!, deCarrefour] } } });
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  expect(screen.getByRole("heading", { level: 2, name: "En Aldi" })).toBeTruthy();
  expect(screen.getByRole("heading", { level: 2, name: "En Carrefour" })).toBeTruthy();
  expect(screen.getByRole("heading", { level: 3, name: "Legumbres, arroz y pasta" })).toBeTruthy();
  await u.click(screen.getByRole("button", { name: "Copiar lista" }));
  expect(writeText).toHaveBeenCalledWith("Lista de la compra\n\nEn Aldi\n\nLegumbres, arroz y pasta\n- Lentejas 1 kg × 1\n\nEn Carrefour\n\nLácteos y huevos\n- Huevo 12 ud × 1");
});

test("con un solo súper no hay encabezados de súper", () => {
  preparar(estado());
  expect(screen.queryByRole("heading", { name: /^En / })).toBeNull();
});

test("mientras se compara, Comparar súpers queda desactivado y generar no hace nada", async () => {
  let sale!: (f: ComparacionSuper[]) => void;
  const generar = vi.fn(async () => ({ ok: false as const, motivo: "error" as const, detalle: "x" }));
  const { u, motor } = preparar(conPrecios(), () => new Promise((ok) => { sale = ok; }), generar);
  await u.click(screen.getByRole("button", { name: "Comparar súpers" }));
  expect((screen.getByRole("button", { name: "Comparar súpers" }) as HTMLButtonElement).disabled).toBe(true);
  await u.click(screen.getByRole("button", { name: "Lanzar" }));
  expect(generar).not.toHaveBeenCalled();
  sale([]);
  await waitFor(() => expect((screen.getByRole("button", { name: "Comparar súpers" }) as HTMLButtonElement).disabled).toBe(false));
  expect(motor.comparar).toHaveBeenCalledOnce();
});

test("comparar: el tope de tiempo se dice en claro y un fallo cualquiera no enseña su texto", async () => {
  const { u } = preparar(conPrecios(), async () => { throw new ErrorMotor("El optimizador ha tardado demasiado.", true); });
  await u.click(screen.getByRole("button", { name: "Comparar súpers" }));
  expect(await screen.findByText("Ha tardado demasiado. Vuelve a intentarlo.")).toBeTruthy();
  expect(screen.queryByText(/optimizador/)).toBeNull();
});

test("Arreglo 2: Ya he comprado está desactivado mientras se genera la semana y mientras se compara", async () => {
  let acaba!: () => void;
  let sale!: (f: ComparacionSuper[]) => void;
  const { u } = preparar(conPrecios(), () => new Promise((ok) => { sale = ok; }), () => new Promise((ok) => { acaba = () => ok({ ok: false, motivo: "error", detalle: "x" }); }));
  const boton = () => screen.getByRole("button", { name: "Ya he comprado" }) as HTMLButtonElement;
  expect(boton().disabled).toBe(false);
  await u.click(screen.getByRole("button", { name: "Lanzar" }));
  expect(boton().disabled).toBe(true);
  acaba();
  await vi.waitFor(() => expect(boton().disabled).toBe(false));
  await u.click(screen.getByRole("button", { name: "Comparar súpers" }));
  expect(boton().disabled).toBe(true);
  sale([]);
  await vi.waitFor(() => expect(boton().disabled).toBe(false));
});

test("Arreglo 2: si la compra se marca como hecha mientras se genera, se descarta la semana nueva", async () => {
  let acaba!: (r: Awaited<ReturnType<Motor["generar"]>>) => void;
  const motor: Motor = { generar: () => new Promise((ok) => { acaba = ok; }), comparar: async () => [], cerrar() {} };
  const escribir = vi.fn(async (_: EstadoApp) => {});
  function Marcar() {
    const { cambiar } = useApp();
    return <button type="button" onClick={() => cambiar((e) => ({ ...e, semana: { ...e.semana!, comprada: true } }))}>Marcar comprada</button>;
  }
  render(<ProveedorApp motor={motor} almacen={{ leer: async () => undefined, escribir, borrar: async () => {} }} cat={catalogo} hoy="2026-12-06" inicial={estado()}><Compra /><Lanzar /><Marcar /></ProveedorApp>);
  const u = userEvent.setup();
  await u.click(screen.getByRole("button", { name: "Lanzar" }));
  await u.click(screen.getByRole("button", { name: "Marcar comprada" }));
  acaba({ ok: true, comidas: [], compra: [], euros: 1, costeIncompleto: false, avisos: [] });
  await vi.waitFor(() => expect((screen.getByRole("button", { name: "Lanzar" }) as HTMLButtonElement).disabled).toBe(false));
  await act(async () => {}); // deja correr lo pendiente (promesas y efectos)
  const ultimo = escribir.mock.calls.at(-1)![0];
  expect(ultimo.semana!.comprada).toBe(true);
  expect(ultimo.semana!.resultado.euros).toBe(3.9); // sigue la semana de antes: no se ha pisado con la nueva
  expect(escribir).toHaveBeenCalledTimes(1);
});

const ofertaDe = (fuente: Oferta["fuente"]): Oferta => ({ ...of("aldi-lentejas-1000", 1000, 1.5), fuente });
const conFuente = (fuente: Oferta["fuente"], extra: Partial<EstadoApp> = {}): EstadoApp => {
  const e = estado(extra);
  const linea: Linea = { ...compra[0]!, envases: [{ oferta: ofertaDe(fuente), unidades: 1 }] };
  return { ...e, semana: { ...e.semana!, resultado: { ...e.semana!.resultado, compra: [linea] } } };
};
const PRECIO_TUYO = [{ cadena: "aldi" as const, ingrediente: "lentejas", euros: 1.2, cantidad: 1000, fecha: "2026-12-01" }];

test("Arreglo 5: el aviso depende de la semana guardada: tras importar precios sin regenerar, sigue", () => {
  preparar(conFuente("orientativo", { preciosUsuario: PRECIO_TUYO }));
  expect(screen.getByText(/Precios orientativos/)).toBeTruthy();
});

test("Arreglo 5: una semana hecha con precios tuyos no avisa de orientativos aunque ya no estén en los ajustes", () => {
  preparar(conFuente("usuario"));
  expect(screen.queryByText(/Precios orientativos/)).toBeNull();
});
