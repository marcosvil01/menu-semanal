// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { App } from "../../src/app/App";

test("la navegación inferior tiene Semana, Compra y Más, con Semana activa", () => {
  render(<App />);
  const nav = screen.getByRole("navigation");
  const botones = nav.querySelectorAll("button");
  expect([...botones].map((b) => b.textContent)).toEqual(["Semana", "Compra", "Más"]);
  expect(screen.getByRole("button", { name: "Semana" }).getAttribute("aria-current")).toBe("page");
  expect(screen.getByRole("button", { name: "Compra" }).getAttribute("aria-current")).toBeNull();
});
