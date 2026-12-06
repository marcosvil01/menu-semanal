// Registro del service worker (public/sw.js lo genera scripts/vite-sw.ts al hacer el build).
// Una versión nueva no se impone: se guarda aquí y App ofrece «Recargar». Hasta entonces la app sigue con la versión vieja.

const oyentes = new Set<() => void>();
let hay = false;
let esperando: ServiceWorker | null = null;
let contenedor: ServiceWorkerContainer | null = null;
let recargarPagina: () => void = () => location.reload();

/** Para useSyncExternalStore en App. */
export const suscribirVersionNueva = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };
export const hayVersionNueva = () => hay;
/** Solo para los tests: deja el módulo como recién cargado. */
export function olvidarVersionNueva() { hay = false; esperando = null; contenedor = null; oyentes.forEach((f) => f()); }

function ofrecer(sw: ServiceWorker) {
  esperando = sw;
  hay = true;
  oyentes.forEach((f) => f());
}

/** Pide a la versión nueva que tome el mando y recarga cuando lo hace (`controllerchange`). */
export function recargarConVersionNueva() {
  if (!esperando || !contenedor) return;
  const recargar = recargarPagina;
  contenedor.addEventListener('controllerchange', () => recargar(), { once: true });
  esperando.postMessage({ tipo: 'saltar' });
}

/** Registra el SW. Un SW que llega instalado cuando la página ya estaba controlada es una versión nueva; en la primera visita no hay nada que ofrecer. */
export async function registrarSW(c: ServiceWorkerContainer, recargar: () => void = () => location.reload()): Promise<void> {
  contenedor = c;
  recargarPagina = recargar;
  try {
    const reg = await c.register('/sw.js');
    if (reg.waiting && c.controller) ofrecer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const nuevo = reg.installing;
      nuevo?.addEventListener('statechange', () => {
        if (nuevo.state === 'installed' && c.controller) ofrecer(nuevo);
      });
    });
  } catch {
    // Sin SW (navegador sin soporte, modo privado…) la app funciona igual, solo que sin conexión no abre.
  }
}

/** Solo en producción (en desarrollo un SW cachearía el código que se está editando) y tras la carga, para no competir con ella. */
export function activarSW() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  addEventListener('load', () => { void registrarSW(navigator.serviceWorker); });
}
