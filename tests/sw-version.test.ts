import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { serviceWorker, versionDe } from "../scripts/vite-sw";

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

// El `public/sw.js` de emergencia del README llega a dist/ copiado por Vite: el plugin no lo pisa con el service worker normal, y lo avisa.
test("serviceWorker: genera dist/sw.js, salvo que haya un public/sw.js (el de emergencia), y entonces avisa", () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "sw-"));
  const dist = path.join(raiz, "dist");
  const publico = path.join(raiz, "public");
  fs.mkdirSync(dist);
  fs.mkdirSync(publico);
  fs.writeFileSync(path.join(dist, "index.html"), "<html></html>");
  const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
  const construir = () => {
    const p = serviceWorker() as unknown as { configResolved: (c: unknown) => void; closeBundle: () => void };
    p.configResolved({ root: raiz, publicDir: publico, build: { outDir: "dist" } });
    p.closeBundle();
    return fs.readFileSync(path.join(dist, "sw.js"), "utf8");
  };
  try {
    expect(construir()).toContain("menu-"); // el normal: cachea con versión
    expect(aviso).not.toHaveBeenCalled();
    fs.writeFileSync(path.join(publico, "sw.js"), "// EMERGENCIA");
    fs.writeFileSync(path.join(dist, "sw.js"), "// EMERGENCIA"); // lo que Vite copia de public/
    expect(construir()).toBe("// EMERGENCIA");
    expect(aviso).toHaveBeenCalledWith("public/sw.js presente: no se genera el service worker (modo emergencia)");
  } finally {
    aviso.mockRestore();
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test("serviceWorker: sin carpeta public (publicDir desactivada) genera el normal", () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "sw-"));
  fs.mkdirSync(path.join(raiz, "dist"));
  fs.writeFileSync(path.join(raiz, "dist", "index.html"), "<html></html>");
  try {
    const p = serviceWorker() as unknown as { configResolved: (c: unknown) => void; closeBundle: () => void };
    p.configResolved({ root: raiz, publicDir: "", build: { outDir: "dist" } });
    p.closeBundle();
    expect(fs.readFileSync(path.join(raiz, "dist", "sw.js"), "utf8")).toContain("menu-");
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});
