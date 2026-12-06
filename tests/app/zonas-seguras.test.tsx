// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { ESTADO_INICIAL } from "../../src/app/datos/estado";
import { Asistente } from "../../src/app/pantallas/Asistente";
import { Dialogo } from "../../src/app/ui/Dialogo";

afterEach(cleanup);

test("el diálogo respeta las zonas seguras (abajo y a los lados) y no pasa de alto de la pantalla, con clases, nunca con style (CSP)", () => {
  render(<Dialogo titulo="¿Seguro?" onCerrar={() => {}}><p>x</p></Dialogo>);
  const d = screen.getByRole("dialog");
  expect(d.className).toContain("pb-[calc(1rem+env(safe-area-inset-bottom))]");
  expect(d.className).toContain("pl-[calc(1rem+env(safe-area-inset-left))]");
  expect(d.className).toContain("pr-[calc(1rem+env(safe-area-inset-right))]");
  expect(d.className).toContain("max-h-[85dvh]");
  expect(d.className).toContain("overflow-y-auto");
  expect(d.hasAttribute("style")).toBe(false);
});

test("el asistente (sin contenedor de App) respeta las zonas seguras (arriba, abajo y a los lados)", () => {
  const { container } = render(<Asistente inicial={structuredClone(ESTADO_INICIAL)} onTerminar={() => {}} />);
  const s = container.querySelector("section")!;
  expect(s.className).toContain("pt-[calc(1rem+env(safe-area-inset-top))]");
  expect(s.className).toContain("pb-[calc(1rem+env(safe-area-inset-bottom))]");
  expect(s.className).toContain("pl-[calc(1rem+env(safe-area-inset-left))]");
  expect(s.className).toContain("pr-[calc(1rem+env(safe-area-inset-right))]");
  expect(s.hasAttribute("style")).toBe(false);
});
