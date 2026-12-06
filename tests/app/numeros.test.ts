import { expect, test } from "vitest";
import { leerNumero } from "../../src/app/datos/numeros";

test("coma o punto como decimal, con espacios alrededor", () => {
  expect(leerNumero("1,5")).toBe(1.5);
  expect(leerNumero("1.5")).toBe(1.5);
  expect(leerNumero(" 2.25 ")).toBe(2.25);
  expect(leerNumero("1.50")).toBe(1.5);
  expect(leerNumero("0.500")).toBe(0.5); // un cero delante no abre un grupo de miles
  expect(leerNumero("12")).toBe(12);
  expect(leerNumero("0")).toBe(0);
});

test("un punto con exactamente 3 cifras detrás y sin coma es separador de miles", () => {
  expect(leerNumero("1.000")).toBe(1000);
  expect(leerNumero("12.500")).toBe(12500);
  expect(leerNumero("1.234.567")).toBe(1234567);
  expect(leerNumero("1.5000")).toBe(1.5);
});

test("con coma, la coma es el decimal y los puntos son miles", () => {
  expect(leerNumero("1.000,50")).toBe(1000.5);
  expect(leerNumero("12.500,5")).toBe(12500.5);
  expect(leerNumero("1000,5")).toBe(1000.5);
});

test("rechaza lo que no es un número", () => {
  for (const malo of ["", "  ", "abc", "-1", "+1", "1e3", "NaN", "Infinity", "1,2,3", "1.2.3", "1.000.5", "1.00,5", ",5", "5,", "1,5.000", "1 000"]) {
    expect(leerNumero(malo), malo).toBeNull();
  }
});

test("decimales: como mucho esos decimales", () => {
  expect(leerNumero("1,35", { decimales: 2 })).toBe(1.35);
  expect(leerNumero("2", { decimales: 2 })).toBe(2);
  expect(leerNumero("1,355", { decimales: 2 })).toBeNull();
  expect(leerNumero("1,5", { decimales: 0 })).toBeNull();
});

test("entero: sin parte decimal", () => {
  expect(leerNumero("3", { entero: true })).toBe(3);
  expect(leerNumero("1.000", { entero: true })).toBe(1000);
  expect(leerNumero("1,5", { entero: true })).toBeNull();
  expect(leerNumero("1.5", { entero: true })).toBeNull();
});

test("min y max son inclusivos y, por defecto, un número que no cabe se rechaza", () => {
  expect(leerNumero("5", { min: 5, max: 5 })).toBe(5);
  expect(leerNumero("4,99", { min: 5 })).toBeNull();
  expect(leerNumero("5,01", { max: 5 })).toBeNull();
  expect(leerNumero("9".repeat(400))).toBeNull();
  expect(leerNumero("9".repeat(400), { max: Infinity })).toBe(Infinity);
});
