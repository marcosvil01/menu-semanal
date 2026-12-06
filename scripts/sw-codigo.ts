// Piezas puras del service worker (sin Node ni DOM): qué se precachea y el código del propio SW.
// scripts/vite-sw.ts las usa al terminar `vite build`; tests/app/sw.test.ts las prueba.

/** Rutas de `dist/` (relativas, como las lista el sistema de archivos) a las URL que se precachean. */
export function listaPrecache(archivos: string[]): string[] {
  const urls = new Set<string>();
  for (const a of archivos) {
    const ruta = a.replaceAll('\\', '/').replace(/^\/+/, '');
    if (ruta === 'sw.js' || ruta === 'CNAME' || ruta.endsWith('.map')) continue;
    if (ruta === 'index.html') urls.add('/');
    urls.add('/' + ruta);
  }
  return [...urls].sort();
}

/** Código del service worker. `lista` y `version` se incrustan como JSON: no se interpretan nunca como código. */
export function codigoSW(lista: string[], version: string): string {
  return `// Generado por scripts/vite-sw.ts. No se edita a mano.
const CACHE = ${JSON.stringify('menu-' + version)};
const LISTA = ${JSON.stringify(lista)};

// Si algún archivo falla, la instalación falla y sigue el SW anterior (con su caché completa).
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(LISTA)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k.startsWith('menu-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const peticion = e.request;
  if (peticion.method !== 'GET' || new URL(peticion.url).origin !== self.location.origin) return;
  const navegacion = peticion.mode === 'navigate';
  // Se abre la caché de esta versión por nombre: con una versión nueva esperando, no se mezclan archivos de las dos.
  e.respondWith(
    caches.open(CACHE)
      .then((c) => c.match(navegacion ? '/index.html' : peticion))
      .then((guardado) => guardado || fetch(peticion)),
  );
});

// La app lo manda cuando el usuario pulsa «Recargar»: la versión nueva pasa a mandar.
self.addEventListener('message', (e) => {
  if (e.data && e.data.tipo === 'saltar') self.skipWaiting();
});
`;
}
