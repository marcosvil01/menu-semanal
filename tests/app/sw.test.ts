import { afterEach, expect, test, vi } from "vitest";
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

afterEach(() => { vi.unstubAllGlobals(); });

// ---- el código del SW, evaluado con `self` y `caches` falsos ----
type Manejador = (e: any) => void;
/** Request falsa (en Node, `new Request("/x")` con ruta relativa falla): guarda url y cache. */
class RequestFalsa { constructor(readonly url: string, init: { cache?: string } = {}) { this.cache = init.cache; } cache: string | undefined; }

function montar(lista = ["/", "/index.html", "/a.js"], version = "abc123", claves: string[] = [], html = "<html></html>") {
  vi.stubGlobal("Request", RequestFalsa);
  const manejadores: Record<string, Manejador> = {};
  const cache = { addAll: vi.fn(async (_: string[]) => {}), match: vi.fn(async (_: unknown): Promise<unknown> => ({ text: async () => html })) };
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
  expect(cache.addAll).toHaveBeenCalledTimes(1);
  const pedidas = cache.addAll.mock.calls[0][0] as unknown as RequestFalsa[];
  expect(pedidas.map((r) => r.url)).toEqual(["/", "/a.js"]);
  expect(pedidas.every((r) => r.cache === "reload")).toBe(true); // sin pasar por la caché HTTP
  expect(cache.match).toHaveBeenCalledWith("/index.html", { ignoreVary: true }); // comprobar el index con otro `Vary` también

  cache.addAll.mockRejectedValueOnce(new Error("sin red"));
  const otro = evento();
  manejadores.install(otro.e);
  await expect(otro.esperar()).rejects.toThrow("sin red");
});

test("install: un index.html que cita un asset que no está en la lista hace fallar la instalación", async () => {
  const html = '<script type="module" src="/assets/index-1.js"></script><link rel="stylesheet" href="/assets/index-1.css">';
  const mal = montar(["/", "/index.html", "/assets/index-1.js"], "v3", [], html);
  const a = mal.evento();
  mal.manejadores.install(a.e);
  await expect(a.esperar()).rejects.toThrow("/assets/index-1.css");

  const bien = montar(["/", "/index.html", "/assets/index-1.js", "/assets/index-1.css"], "v3", [], html);
  const b = bien.evento();
  bien.manejadores.install(b.e);
  await expect(b.esperar()).resolves.toBeDefined();
});

test("install: sin /index.html en la caché tras addAll, falla", async () => {
  const { manejadores, cache, evento } = montar();
  cache.match.mockResolvedValueOnce(undefined);
  const { e, esperar } = evento();
  manejadores.install(e);
  await expect(esperar()).rejects.toThrow();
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

const peticion = (url: string, extra: { mode?: string; method?: string; accept?: string } = {}) => ({
  url, method: extra.method ?? "GET", mode: extra.mode ?? "cors", headers: { get: (k: string) => (k.toLowerCase() === "accept" ? (extra.accept ?? "*/*") : null) },
});
const HTML = "text/html,application/xhtml+xml";
const ORIGEN = "https://menu.marcosvil01.test";

test("fetch de navegación responde con /index.html cacheado", async () => {
  const { manejadores, cache } = montar();
  const html = { dentro: "index" };
  cache.match.mockResolvedValueOnce(html);
  const respondWith = vi.fn();
  manejadores.fetch({ request: peticion(ORIGEN + "/?x=1", { mode: "navigate", accept: HTML }), respondWith });
  expect(respondWith).toHaveBeenCalledTimes(1);
  await expect(respondWith.mock.calls[0][0]).resolves.toBe(html);
  expect(cache.match).toHaveBeenCalledWith("/index.html", { ignoreVary: true });
});

test("fetch de un recurso: caché primero; si no está, red sin guardar", async () => {
  const { manejadores, cache, caches } = montar();
  const enCache = { dentro: "wasm" };
  cache.match.mockResolvedValueOnce(enCache);
  const r1 = vi.fn();
  const req = peticion(ORIGEN + "/assets/a.wasm");
  manejadores.fetch({ request: req, respondWith: r1 });
  await expect(r1.mock.calls[0][0]).resolves.toBe(enCache);

  cache.match.mockResolvedValueOnce(undefined);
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
  const { manejadores, cache } = montar();
  cache.match.mockResolvedValueOnce(undefined);
  const red = { dentro: "red" };
  vi.stubGlobal("fetch", vi.fn(async () => red));
  try {
    const respondWith = vi.fn();
    manejadores.fetch({ request: peticion(ORIGEN + "/", { mode: "navigate", accept: HTML }), respondWith });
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

test("una petición 'navigate' que no pide HTML no recibe index.html", async () => {
  const { manejadores, cache } = montar();
  const png = { dentro: "png" };
  cache.match.mockResolvedValueOnce(png);
  const respondWith = vi.fn();
  const req = peticion(ORIGEN + "/icono-192.png", { mode: "navigate", accept: "image/png" });
  manejadores.fetch({ request: req, respondWith });
  await expect(respondWith.mock.calls[0][0]).resolves.toBe(png);
  expect(cache.match).toHaveBeenCalledWith(req, { ignoreVary: true });
});
