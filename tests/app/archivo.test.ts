import { expect, test } from "vitest";
import { leerArchivo } from "../../src/app/datos/archivo";

test("leerArchivo devuelve el texto", async () => {
  expect(await leerArchivo(new File(['{"a":1}'], "a.json"), 100)).toEqual({ texto: '{"a":1}' });
});

test("un archivo que pasa del tope se rechaza sin leerlo", async () => {
  const f = new File(["x".repeat(11)], "a.json");
  const leer = f.text.bind(f);
  let leido = false;
  f.text = () => { leido = true; return leer(); };
  expect(await leerArchivo(f, 10)).toEqual({ error: "El archivo es demasiado grande." });
  expect(leido).toBe(false);
  expect(await leerArchivo(new File(["x".repeat(10)], "b.json"), 10)).toEqual({ texto: "x".repeat(10) }); // justo en el tope vale
});

test("si el navegador no puede leerlo, se dice y no lanza", async () => {
  const f = new File(["x"], "a.json");
  f.text = () => Promise.reject(new Error("NotReadableError"));
  expect(await leerArchivo(f, 10)).toEqual({ error: "No se ha podido leer el archivo." });
});
