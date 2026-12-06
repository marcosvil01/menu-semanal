// Registro del service worker (dist/sw.js lo genera scripts/vite-sw.ts al hacer el build).
// Una versión nueva no se impone: se guarda aquí y App ofrece «Recargar». Hasta entonces la app sigue con la versión vieja.

const oyentes = new Set<() => void>();
let hay = false;
let esperando: ServiceWorker | null = null;
let registro: ServiceWorkerRegistration | null = null;
let recargarPagina: () => void = () => location.reload();
let recargando = false; // «Recargar» ya pulsado: un segundo clic no repite nada

/** Para useSyncExternalStore en App. */
export const suscribirVersionNueva = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };
export const hayVersionNueva = () => hay;
/** Solo para los tests: deja el módulo como recién cargado. */
export function olvidarVersionNueva() {
  hay = false; esperando = null; registro = null; recargando = false;
  oyentes.forEach((f) => f());
}

function ofrecer(sw: ServiceWorker | null) {
  esperando = sw;
  hay = true;
  oyentes.forEach((f) => f());
}

/**
 * «Recargar». Si la versión nueva ya manda (otra pestaña la activó), se recarga directamente.
 * Si sigue esperando, se le pide que tome el mando y se recarga cuando lo hace (`controllerchange`, ver `registrarSW`).
 */
export function recargarConVersionNueva() {
  if (!hay || recargando) return;
  recargando = true;
  if (esperando && esperando.state === 'installed') esperando.postMessage({ tipo: 'saltar' });
  else recargarPagina();
}

/**
 * «Recargar página» cuando la app ha fallado al pintar. Si ya hay una versión nueva esperando, igual que la franja. Si no, se busca una
 * (el arreglo puede estar publicado y el navegador aún no haberlo mirado) y se recarga; sin red o sin SW, se recarga igualmente.
 */
export async function recargarDesdeFallo() {
  if (hay) { recargarConVersionNueva(); return; }
  await registro?.update().catch(() => {});
  recargarPagina();
}

/** Al volver a la pestaña se buscan versiones nuevas: una PWA abierta días no navega y el navegador no preguntaría. */
function alVolver() {
  if (document.visibilityState === 'visible') registro?.update().catch(() => {}); // sin red no pasa nada
}

/**
 * Registra el SW. Un SW que llega instalado cuando la página ya estaba controlada es una versión nueva;
 * en la primera visita (sin controlador) no hay nada que ofrecer.
 */
export async function registrarSW(c: ServiceWorkerContainer, recargar: () => void = () => location.reload()): Promise<void> {
  recargarPagina = recargar;
  const controlada = c.controller !== null;
  // Cambio de controlador: si lo pedimos nosotros, se recarga; si no (otra pestaña activó la versión nueva) y esta pestaña ya
  // estaba controlada, se ofrece recargar, porque el SW que manda ya no es el de esta página.
  c.addEventListener('controllerchange', () => {
    if (recargando) recargarPagina();
    else if (controlada) ofrecer(esperando);
  });
  try {
    const reg = await c.register('/sw.js');
    registro = reg;
    document.addEventListener('visibilitychange', alVolver); // la misma función: no se acumula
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
