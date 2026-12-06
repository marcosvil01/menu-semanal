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

// Se pide todo con cache: 'reload' (sin pasar por la caché HTTP, que podría tener un archivo sin hash de una versión anterior).
// Si algo falla, o el index.html cita un /assets/ que no está en LISTA, la instalación falla y sigue el SW anterior (con su caché completa).
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(LISTA.map((u) => new Request(u, { cache: 'reload' }))).then(() => c.match('/index.html', { ignoreVary: true })))
      .then((index) => {
        if (!index) throw new Error('Falta /index.html en la caché');
        return index.text();
      })
      .then((html) => {
        for (const m of html.matchAll(/(?:src|href)="(\\/assets\\/[^"]+)"/g)) {
          if (!LISTA.includes(m[1])) throw new Error('index.html cita ' + m[1] + ', que no está en la lista');
        }
      }),
  );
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
  // Solo una navegación a una página (pide HTML) recibe el index.html.
  const navegacion = peticion.mode === 'navigate' && (peticion.headers.get('accept') || '').includes('text/html');
  // Se abre la caché de esta versión por nombre: con una versión nueva esperando, no se mezclan archivos de las dos.
  // ignoreVary: los archivos son estáticos y un «Vary: Origin» (p. ej. vite preview) haría fallar el match de las peticiones de módulos y no abriría sin red.
  e.respondWith(
    caches.open(CACHE)
      .then((c) => c.match(navegacion ? '/index.html' : peticion, { ignoreVary: true }))
      .then((guardado) => guardado || fetch(peticion)),
  );
});

// La app lo manda cuando el usuario pulsa «Recargar»: la versión nueva pasa a mandar.
self.addEventListener('message', (e) => {
  if (e.data && e.data.tipo === 'saltar') self.skipWaiting();
});
`;
}
