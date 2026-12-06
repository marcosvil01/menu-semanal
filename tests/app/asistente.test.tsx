// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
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

test("flujo completo: Ana, alergia a cacahuetes, vegetariana, desayunos del lunes, 60 €, Aldi", async () => {
  const { onTerminar, u } = preparar();
  expect(screen.getByText("Paso 1 de 4")).toBeTruthy();
  await u.type(screen.getByRole("textbox", { name: "Nombre" }), "Ana");
  await u.type(screen.getByRole("spinbutton", { name: "Edad" }), "34");
  await u.click(screen.getByRole("button", { name: "Añadir persona" }));
  await siguiente(u);

  expect(screen.getByText("Paso 2 de 4")).toBeTruthy();
  expect(screen.getByText("Revisa siempre la etiqueta.")).toBeTruthy();
  await u.click(within(screen.getByRole("group", { name: "Cacahuetes" })).getByRole("radio", { name: "Alergia: nunca" }));
  await u.click(within(screen.getByRole("group", { name: "Huevo" })).getByRole("radio", { name: "Evitar si se puede" }));
  await u.click(screen.getByRole("checkbox", { name: "Vegetariana" }));
  expect(screen.getByRole("checkbox", { name: "Niño o niña pequeña" })).toBeTruthy();
  await siguiente(u);

  expect(screen.getByText("Paso 3 de 4")).toBeTruthy();
  await u.click(screen.getByRole("switch", { name: "Lunes, desayuno" }));
  expect((screen.getByRole("switch", { name: "Lunes, comida" }) as HTMLInputElement).checked).toBe(true);
  await u.selectOptions(screen.getByRole("combobox", { name: "Tiempo máximo entre semana" }), "45");
  await siguiente(u);

  expect(screen.getByText("Paso 4 de 4")).toBeTruthy();
  await u.type(screen.getByRole("spinbutton", { name: "Presupuesto semanal (€)" }), "60");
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
