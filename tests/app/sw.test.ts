import { expect, test, vi } from "vitest";
import { codigoSW, listaPrecache } from "../../scripts/sw-codigo";

const ARCHIVOS = [
  "index.html", "tema.js", "icono.svg", "manifest.webmanifest", "icono-192.png", "data/catalogo.json",
  "assets/index-a1b2c3.js", "assets/highs-d4e5f6.wasm", "assets/index-a1b2c3.js.map", "sw.js", "CNAME",
];

test("listaPrecache: rutas con / inicial, index.html también como /, sin sw.js, mapas ni CNAME", () => {
  const lista = listaPrecache(ARCHIVOS);
  expect(lista).toContain("/");
  expect(lista).toContain("/index.html");
  expect(lista).toContain("/assets/highs-d4e5f6.wasm");
  expect(lista).toContain("/tema.js");
  expect(lista).toContain("/manifest.webmanifest");
  expect(lista).not.toContain("/sw.js");
  expect(lista).not.toContain("/CNAME");
  expect(lista.some((r) => r.endsWith(".map"))).toBe(false);
  expect(lista.every((r) => r.startsWith("/"))).toBe(true);
  expect(new Set(lista).size).toBe(lista.length);
  expect(lista).toHaveLength(ARCHIVOS.length - 3 + 1); // se van 3 y index.html se duplica como "/"
});

test("listaPrecache acepta rutas con barras de Windows", () => {
  expect(listaPrecache(["assets\\a.js"])).toEqual(["/assets/a.js"]);
});

// ---- el código del SW, evaluado con `self` y `caches` falsos ----
type Manejador = (e: any) => void;
function montar(lista = ["/", "/index.html", "/a.js"], version = "abc123", claves: string[] = []) {
  const manejadores: Record<string, Manejador> = {};
  const cache = { addAll: vi.fn(async (_: string[]) => {}), match: vi.fn(async (_: unknown): Promise<unknown> => undefined) };
  const caches = {
    open: vi.fn(async (_: string) => cache),
    keys: vi.fn(async () => claves),
    delete: vi.fn(async (_: string) => true),
    match: vi.fn(async () => undefined),
  };
  const clients = { claim: vi.fn(async () => {}) };
  const self = {
    addEventListener: (tipo: string, f: Manejador) => { manejadores[tipo] = f; },
    skipWaiting: vi.fn(),
    clients,
    location: { origin: "https://menu.marcosvil01.test" },
  };
  const codigo = codigoSW(lista, version);
  new Function("self", "caches", codigo)(self, caches);
  const evento = (extra: object = {}) => {
    const esperas: Promise<unknown>[] = [];
    return { e: { waitUntil: (p: Promise<unknown>) => { esperas.push(p); }, ...extra }, esperar: () => Promise.all(esperas) };
  };
  return { codigo, manejadores, cache, caches, clients, self, evento };
}

test("codigoSW contiene la versión y la lista", () => {
  const { codigo } = montar(["/", "/x.js"], "v1hash");
  expect(codigo).toContain("menu-v1hash");
  expect(codigo).toContain('"/x.js"');
});

test("install: abre menu-{version} y precachea la lista; si addAll falla, falla la instalación", async () => {
  const { manejadores, caches, cache, evento } = montar(["/", "/a.js"], "v2");
  const { e, esperar } = evento();
  manejadores.install(e);
  await esperar();
  expect(caches.open).toHaveBeenCalledWith("menu-v2");
  expect(cache.addAll).toHaveBeenCalledWith(["/", "/a.js"]);

  cache.addAll.mockRejectedValueOnce(new Error("sin red"));
  const otro = evento();
  manejadores.install(otro.e);
  await expect(otro.esperar()).rejects.toThrow("sin red");
});

test("install no hace skipWaiting: la versión nueva espera a que el usuario recargue", async () => {
  const { manejadores, self, evento } = montar();
  const { e, esperar } = evento();
  manejadores.install(e);
  await esperar();
  expect(self.skipWaiting).not.toHaveBeenCalled();
});

test("activate: borra solo las cachés menu-* de otras versiones y reclama los clientes", async () => {
  const { manejadores, caches, clients, evento } = montar(undefined, "nueva", ["menu-viejo", "menu-nueva", "otra-cosa"]);
  const { e, esperar } = evento();
  manejadores.activate(e);
  await esperar();
  expect(caches.delete).toHaveBeenCalledTimes(1);
  expect(caches.delete).toHaveBeenCalledWith("menu-viejo");
  expect(clients.claim).toHaveBeenCalled();
});

const peticion = (url: string, extra: object = {}) => ({ url, method: "GET", mode: "cors", ...extra });
const ORIGEN = "https://menu.marcosvil01.test";

test("fetch de navegación responde con /index.html cacheado", async () => {
  const { manejadores, cache, evento } = montar();
  const html = { dentro: "index" };
  cache.match.mockResolvedValueOnce(html);
  const respondWith = vi.fn();
  manejadores.fetch({ request: peticion(ORIGEN + "/?x=1", { mode: "navigate" }), respondWith });
  expect(respondWith).toHaveBeenCalledTimes(1);
  await expect(respondWith.mock.calls[0][0]).resolves.toBe(html);
  expect(cache.match).toHaveBeenCalledWith("/index.html");
  void evento;
});

test("fetch de un recurso: caché primero; si no está, red sin guardar", async () => {
  const { manejadores, cache, evento, caches } = montar();
  void evento;
  const enCache = { dentro: "wasm" };
  cache.match.mockResolvedValueOnce(enCache);
  const r1 = vi.fn();
  const req = peticion(ORIGEN + "/assets/a.wasm");
  manejadores.fetch({ request: req, respondWith: r1 });
  await expect(r1.mock.calls[0][0]).resolves.toBe(enCache);

  const red = { dentro: "red" };
  const fetchFalso = vi.fn(async () => red);
  vi.stubGlobal("fetch", fetchFalso);
  try {
    const r2 = vi.fn();
    const req2 = peticion(ORIGEN + "/otro.png");
    manejadores.fetch({ request: req2, respondWith: r2 });
    await expect(r2.mock.calls[0][0]).resolves.toBe(red);
    expect(fetchFalso).toHaveBeenCalledWith(req2);
    expect(cache.addAll).not.toHaveBeenCalled();
    expect(caches.open).toHaveBeenCalledWith("menu-abc123");
  } finally {
    vi.unstubAllGlobals();
  }
});

test("fetch de navegación sin index.html en caché cae a la red", async () => {
  const { manejadores } = montar();
  const red = { dentro: "red" };
  vi.stubGlobal("fetch", vi.fn(async () => red));
  try {
    const respondWith = vi.fn();
    manejadores.fetch({ request: peticion(ORIGEN + "/", { mode: "navigate" }), respondWith });
    await expect(respondWith.mock.calls[0][0]).resolves.toBe(red);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("fetch ignora lo que no es GET o no es del mismo origen", () => {
  const { manejadores } = montar();
  const respondWith = vi.fn();
  manejadores.fetch({ request: peticion(ORIGEN + "/data", { method: "POST" }), respondWith });
  manejadores.fetch({ request: peticion("https://otro.example/x.js"), respondWith });
  expect(respondWith).not.toHaveBeenCalled();
});

test("el mensaje {tipo:'saltar'} llama a skipWaiting; otros mensajes no", () => {
  const { manejadores, self } = montar();
  manejadores.message({ data: { tipo: "otro" } });
  manejadores.message({ data: null });
  expect(self.skipWaiting).not.toHaveBeenCalled();
  manejadores.message({ data: { tipo: "saltar" } });
  expect(self.skipWaiting).toHaveBeenCalledTimes(1);
});
