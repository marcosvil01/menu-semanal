import { expect, test, vi } from "vitest";
import { pedirPersistencia } from "../../src/app/persistencia";

test("pide persistencia al arrancar y no espera la respuesta", () => {
  const persist = vi.fn(() => new Promise<boolean>(() => {})); // nunca responde
  pedirPersistencia({ persist });
  expect(persist).toHaveBeenCalledTimes(1);
});

test("si el navegador no ofrece la API, no pasa nada", () => {
  expect(() => pedirPersistencia(undefined)).not.toThrow();
  expect(() => pedirPersistencia({} as StorageManager)).not.toThrow();
});

test("si persist rechaza o lanza, se ignora: el rechazo queda atendido", () => {
  const rechazo = Promise.reject(new Error("no"));
  const atendido = vi.spyOn(rechazo, "catch");
  expect(() => pedirPersistencia({ persist: () => rechazo })).not.toThrow();
  expect(atendido).toHaveBeenCalledTimes(1);
  expect(() => pedirPersistencia({ persist: () => { throw new Error("no"); } })).not.toThrow();
});
