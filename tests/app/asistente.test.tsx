// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { Asistente } from "../../src/app/pantallas/Asistente";
import { ESTADO_INICIAL } from "../../src/app/datos/estado";

const preparar = () => {
  const onTerminar = vi.fn();
  render(<Asistente inicial={structuredClone(ESTADO_INICIAL)} onTerminar={onTerminar} />);
  return { onTerminar, u: userEvent.setup() };
};
const siguiente = (u: ReturnType<typeof userEvent.setup>) => u.click(screen.getByRole("button", { name: "Siguiente" }));
const radioDe = (alergeno: string, nombre: string, persona = "Ana") => within(screen.getByRole("radiogroup", { name: `${alergeno} para ${persona}` })).getByRole("radio", { name: nombre }) as HTMLInputElement;

test("flujo completo: Ana, alergia a cacahuetes, vegetariana, desayunos del lunes, 60 €, Aldi", async () => {
  const { onTerminar, u } = preparar();
  expect(screen.getByText("Paso 1 de 4")).toBeTruthy();
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Ana");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "34");
  await u.click(screen.getByRole("button", { name: "Añadir persona" }));
  await siguiente(u);

  expect(screen.getByText("Paso 2 de 4")).toBeTruthy();
  expect(screen.getByText("Revisa siempre la etiqueta.")).toBeTruthy();
  await u.click(radioDe("Cacahuetes", "Alergia"));
  await u.click(radioDe("Huevo", "Evitar"));
  expect(screen.getByText("Alergias: cacahuetes · Evitar: huevo")).toBeTruthy();
  await u.click(screen.getByRole("checkbox", { name: "Vegetariana" }));
  expect(screen.getByRole("checkbox", { name: "Niño o niña pequeña" })).toBeTruthy();
  await siguiente(u);

  expect(screen.getByText("Paso 3 de 4")).toBeTruthy();
  await u.click(screen.getByRole("switch", { name: "Lunes, desayuno" }));
  expect((screen.getByRole("switch", { name: "Lunes, comida" }) as HTMLInputElement).checked).toBe(true);
  await u.selectOptions(screen.getByRole("combobox", { name: "Tiempo máximo entre semana" }), "45");
  await siguiente(u);

  expect(screen.getByText("Paso 4 de 4")).toBeTruthy();
  await u.type(screen.getByRole("textbox", { name: "Presupuesto semanal (€)" }), "60");
  expect((screen.getByRole("checkbox", { name: "Aldi" }) as HTMLInputElement).checked).toBe(true);
  await u.click(screen.getByRole("button", { name: "Crear mi semana" }));

  expect(onTerminar).toHaveBeenCalledOnce();
  const e = onTerminar.mock.calls[0][0];
  expect(e.asistenteHecho).toBe(true);
  expect(e.personas).toHaveLength(1);
  expect(e.personas[0]).toMatchObject({ nombre: "Ana", edad: 34, racion: 1, alergias: ["cacahuete"], evitar: ["huevo"], dietas: ["vegetariana"] });
  expect(e.personas[0].id).toBeTruthy();
  expect(e.ajustes.comidas.desayuno[0]).toBe(true);
  expect(e.ajustes).toMatchObject({ presupuesto: 60, cadenas: ["aldi"], tiempoEntreSemana: 45 });
});

test("edad 0 muestra el error y no avanza", async () => {
  const { u } = preparar();
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Bebé");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "0");
  await u.click(screen.getByRole("button", { name: "Añadir persona" }));
  const error = screen.getByText("La app es para personas de 1 año o más.");
  expect(screen.getByRole("spinbutton", { name: "Edad" }).getAttribute("aria-describedby")).toBe(error.id);
  await siguiente(u);
  expect(screen.getByText("Paso 1 de 4")).toBeTruthy();
});

test("sin personas no se avanza", async () => {
  const { u } = preparar();
  await siguiente(u);
  expect(screen.getByText("Añade al menos una persona.")).toBeTruthy();
  expect(screen.getByText("Paso 1 de 4")).toBeTruthy();
});

test("sin súpers no termina; Atrás vuelve al paso anterior", async () => {
  const { onTerminar, u } = preparar();
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Ana");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "34");
  await siguiente(u); // añade a Ana al pasar
  await siguiente(u);
  await siguiente(u);
  await u.click(screen.getByRole("checkbox", { name: "Aldi" }));
  await u.click(screen.getByRole("button", { name: "Crear mi semana" }));
  expect(screen.getByText("Elige al menos un súper.")).toBeTruthy();
  expect(onTerminar).not.toHaveBeenCalled();
  await u.click(screen.getByRole("button", { name: "Atrás" }));
  expect(screen.getByText("Paso 3 de 4")).toBeTruthy();
});

test("código postal de 5 cifras u opcional", async () => {
  const { onTerminar, u } = preparar();
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Ana");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "34");
  await siguiente(u); await siguiente(u); await siguiente(u);
  await u.type(screen.getByRole("textbox", { name: "Código postal (opcional)" }), "280");
  await u.click(screen.getByRole("button", { name: "Crear mi semana" }));
  expect(screen.getByText("El código postal tiene 5 cifras.")).toBeTruthy();
  await u.type(screen.getByRole("textbox", { name: "Código postal (opcional)" }), "01");
  await u.click(screen.getByRole("button", { name: "Crear mi semana" }));
  expect(onTerminar.mock.calls[0][0].ajustes).toMatchObject({ codigoPostal: "28001", presupuesto: null });
});

const irAlPaso4 = async (u: ReturnType<typeof userEvent.setup>) => {
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Ana");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "34");
  await siguiente(u); await siguiente(u); await siguiente(u);
};

test("con dos súpers aparece el modo de compra; con uno no", async () => {
  const { onTerminar, u } = preparar();
  await irAlPaso4(u);
  expect(screen.queryByRole("group", { name: "¿Cómo quieres comprar?" })).toBeNull();
  expect(screen.getByText("El primero que marques es tu súper principal.")).toBeTruthy();
  expect(screen.getByText("(principal)")).toBeTruthy();
  await u.click(screen.getByRole("checkbox", { name: "Carrefour" }));
  const modo = screen.getByRole("group", { name: "¿Cómo quieres comprar?" });
  expect((within(modo).getByRole("radio", { name: "Todo en un súper" }) as HTMLInputElement).checked).toBe(true);
  await u.click(within(modo).getByRole("radio", { name: "Repartir entre los dos primeros si sale más barato" }));
  await u.click(screen.getByRole("button", { name: "Crear mi semana" }));
  expect(onTerminar.mock.calls[0][0].ajustes).toMatchObject({ modoSupers: "hasta2", cadenas: ["aldi", "carrefour"] });
});

test("con un solo súper se guarda 'uno' aunque el modo inicial sea 'hasta2'", async () => {
  const onTerminar = vi.fn();
  const inicial = structuredClone(ESTADO_INICIAL);
  inicial.ajustes.modoSupers = "hasta2";
  render(<Asistente inicial={inicial} onTerminar={onTerminar} />);
  const u = userEvent.setup();
  await irAlPaso4(u);
  await u.click(screen.getByRole("button", { name: "Crear mi semana" }));
  expect(onTerminar.mock.calls[0][0].ajustes.modoSupers).toBe("uno");
});

test("la alergia marcada se conserva al ir y volver, y llega al estado final", async () => {
  const { onTerminar, u } = preparar();
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Ana");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "34");
  await siguiente(u);
  await u.click(radioDe("Cacahuetes", "Alergia"));
  await siguiente(u); await siguiente(u);
  expect(screen.getByText("Paso 4 de 4")).toBeTruthy();
  await u.click(screen.getByRole("button", { name: "Atrás" }));
  await u.click(screen.getByRole("button", { name: "Atrás" }));
  expect(radioDe("Cacahuetes", "Alergia").checked).toBe(true);
  await siguiente(u); await siguiente(u);
  await u.click(screen.getByRole("button", { name: "Crear mi semana" }));
  expect(onTerminar.mock.calls[0][0].personas[0].alergias).toContain("cacahuete");
});

test("nunca -> evitar -> no deja el alérgeno fuera de alergias y de evitar", async () => {
  const { onTerminar, u } = preparar();
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Ana");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "34");
  await siguiente(u);
  await u.click(radioDe("Soja", "Alergia"));
  await u.click(radioDe("Soja", "Evitar"));
  await u.click(radioDe("Soja", "No"));
  expect(radioDe("Soja", "No").checked).toBe(true);
  await siguiente(u); await siguiente(u);
  await u.click(screen.getByRole("button", { name: "Crear mi semana" }));
  const p = onTerminar.mock.calls[0][0].personas[0];
  expect(p.alergias).not.toContain("soja");
  expect(p.evitar).not.toContain("soja");
});

test("una persona que ya traía alergia a la leche la conserva", async () => {
  const onTerminar = vi.fn();
  const inicial = structuredClone(ESTADO_INICIAL);
  inicial.personas = [{ id: "p1", nombre: "Leo", edad: 8, racion: 0.7, alergias: ["leche"], evitar: [], dietas: [], noMeGusta: [] }];
  render(<Asistente inicial={inicial} onTerminar={onTerminar} />);
  const u = userEvent.setup();
  await siguiente(u);
  expect(radioDe("Leche", "Alergia", "Leo").checked).toBe(true);
  await siguiente(u); await siguiente(u);
  await u.click(screen.getByRole("button", { name: "Crear mi semana" }));
  expect(onTerminar.mock.calls[0][0].personas[0]).toMatchObject({ id: "p1", alergias: ["leche"] });
});

test("el foco no se mueve al título al montar, solo al cambiar de paso", async () => {
  const { u } = preparar();
  const titulo = screen.getByRole("heading", { name: "Quién come" });
  expect(document.activeElement).not.toBe(titulo);
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Ana");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "34");
  await siguiente(u);
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Alergias y dietas" }));
});

test("un presupuesto que no es un número da error bajo el campo y no deja terminar; vacío es sin límite; la coma vale", async () => {
  const { onTerminar, u } = preparar();
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Ana");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "34");
  await siguiente(u); await siguiente(u); await siguiente(u);
  const campo = screen.getByRole("textbox", { name: "Presupuesto semanal (€)" });
  for (const malo of ["abc", "-5", "1e3", "12 euros"]) {
    await u.clear(campo);
    await u.type(campo, malo);
    await u.click(screen.getByRole("button", { name: "Crear mi semana" }));
    const error = await screen.findByText("Escribe una cantidad en euros, o déjalo vacío para no poner límite.");
    expect(campo.getAttribute("aria-describedby")).toContain(error.id);
    expect(onTerminar, malo).not.toHaveBeenCalled();
  }
  await u.clear(campo);
  await u.type(campo, "72,50");
  expect(screen.queryByText("Escribe una cantidad en euros, o déjalo vacío para no poner límite.")).toBeNull();
  await u.click(screen.getByRole("button", { name: "Crear mi semana" }));
  expect(onTerminar.mock.calls[0][0].ajustes.presupuesto).toBe(72.5);
});

test("el presupuesto lee el punto de miles: 1.000 son mil euros", async () => {
  const { onTerminar, u } = preparar();
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Ana");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "34");
  await siguiente(u); await siguiente(u); await siguiente(u);
  await u.type(screen.getByRole("textbox", { name: "Presupuesto semanal (€)" }), "1.000");
  await u.click(screen.getByRole("button", { name: "Crear mi semana" }));
  expect(onTerminar.mock.calls[0][0].ajustes.presupuesto).toBe(1000);
});

const persona = (id: string, nombre: string, extra = {}) => ({ id, nombre, edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [], ...extra });

test("alérgenos: un radiogroup «{alérgeno} para {persona}» por fila, con los 14 y tres opciones", async () => {
  const inicial = structuredClone(ESTADO_INICIAL);
  inicial.personas = [persona("a", "Ana")];
  render(<Asistente inicial={inicial} onTerminar={vi.fn()} />);
  await siguiente(userEvent.setup());
  const grupos = screen.getAllByRole("radiogroup");
  expect(grupos).toHaveLength(14);
  expect(grupos[0]!.getAttribute("aria-label")).toBe("Gluten para Ana");
  expect(within(grupos[0]!).getAllByRole("radio").map((r) => r.closest("label")!.textContent)).toEqual(["No", "Evitar", "Alergia"]);
  expect(radioDe("Gluten", "No").checked).toBe(true);
});

test("cada persona va en un details con su resumen; con una sola sale abierto y con varias, solo el primero abierto", async () => {
  const u = userEvent.setup();
  const una = structuredClone(ESTADO_INICIAL);
  una.personas = [persona("a", "Ana", { alergias: ["leche", "huevo"], evitar: ["soja"] })];
  render(<Asistente inicial={una} onTerminar={vi.fn()} />);
  await siguiente(u);
  const d = screen.getByText("Ana").closest("details")!;
  expect(d.open).toBe(true);
  expect(within(d).getByText("Alergias: huevo, leche · Evitar: soja")).toBeTruthy();
  cleanup();

  const varias = structuredClone(ESTADO_INICIAL);
  varias.personas = [persona("a", "Ana"), persona("b", "Leo", { evitar: ["apio"] })];
  render(<Asistente inicial={varias} onTerminar={vi.fn()} />);
  await siguiente(u);
  const [ana, leo] = [...document.querySelectorAll("details")];
  expect([ana!.open, leo!.open]).toEqual([true, false]);
  expect(within(ana!).getByText("Sin alergias marcadas")).toBeTruthy();
  expect(within(leo!).getByText("Evitar: apio")).toBeTruthy();
  await u.click(within(leo!).getByText("Leo"));
  expect(leo!.open).toBe(true);
  await u.click(radioDe("Gluten", "Alergia", "Leo"));
  expect(within(leo!).getByText("Alergias: gluten · Evitar: apio")).toBeTruthy();
  expect(within(ana!).getByText("Sin alergias marcadas")).toBeTruthy();
});

test("con el foco en un radio del grupo, la flecha derecha cambia la selección (teclado)", async () => {
  const u = userEvent.setup();
  const inicial = structuredClone(ESTADO_INICIAL);
  inicial.personas = [persona("a", "Ana")];
  render(<Asistente inicial={inicial} onTerminar={vi.fn()} />);
  await siguiente(u);
  radioDe("Gluten", "No").focus();
  await u.keyboard("{ArrowRight}");
  expect(radioDe("Gluten", "Evitar").checked).toBe(true);
  expect(screen.getByText("Evitar: gluten")).toBeTruthy();
  await u.keyboard("{ArrowRight}");
  expect(radioDe("Gluten", "Alergia").checked).toBe(true);
});

test("cerrar y volver a abrir el details de una persona mantiene el radio marcado", async () => {
  const u = userEvent.setup();
  const inicial = structuredClone(ESTADO_INICIAL);
  inicial.personas = [persona("a", "Ana")];
  render(<Asistente inicial={inicial} onTerminar={vi.fn()} />);
  await siguiente(u);
  await u.click(radioDe("Soja", "Alergia"));
  const d = screen.getByText("Ana").closest("details")!;
  await u.click(within(d).getByText("Ana")); // cierra
  expect(d.open).toBe(false);
  await u.click(within(d).getByText("Ana")); // abre
  expect(d.open).toBe(true);
  expect(radioDe("Soja", "Alergia").checked).toBe(true);
  expect(within(d).getByText("Alergias: soja")).toBeTruthy();
});

test("las dietas y las alergias llevan su rótulo", async () => {
  const inicial = structuredClone(ESTADO_INICIAL);
  inicial.personas = [persona("a", "Ana")];
  render(<Asistente inicial={inicial} onTerminar={vi.fn()} />);
  await siguiente(userEvent.setup());
  expect(screen.getByRole("heading", { level: 3, name: "Alergias" })).toBeTruthy();
  expect(screen.getByRole("group", { name: "Dietas" })).toBeTruthy();
});
