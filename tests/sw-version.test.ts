import { expect, test } from "vitest";
import { versionDe } from "../scripts/vite-sw";

const buf = (s: string) => Buffer.from(s);

test("versionDe: 10 caracteres hex, estable y sensible a ruta y contenido", () => {
  const a = versionDe([{ ruta: "index.html", contenido: buf("hola") }, { ruta: "a.js", contenido: buf("x") }]);
  expect(a).toMatch(/^[0-9a-f]{10}$/);
  expect(versionDe([{ ruta: "index.html", contenido: buf("hola") }, { ruta: "a.js", contenido: buf("x") }])).toBe(a);
  expect(versionDe([{ ruta: "index.html", contenido: buf("hola!") }, { ruta: "a.js", contenido: buf("x") }])).not.toBe(a);
  expect(versionDe([{ ruta: "index.htm", contenido: buf("hola") }, { ruta: "a.js", contenido: buf("x") }])).not.toBe(a);
});

test("versionDe no depende del orden en que se lean los archivos", () => {
  const x = { ruta: "a.js", contenido: buf("1") };
  const y = { ruta: "b.js", contenido: buf("2") };
  expect(versionDe([x, y])).toBe(versionDe([y, x]));
});
