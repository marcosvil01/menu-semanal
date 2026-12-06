import type { EstadoApp } from './datos/estado';

type Tema = EstadoApp['ajustes']['tema'];

/** Clave del espejo en localStorage que lee `public/tema.js` antes de pintar. 'claro' u 'oscuro'; sin clave, el del sistema. */
export const CLAVE_TEMA = 'menu-tema';
const FONDO = { claro: '#f7f9fa', oscuro: '#1f3038' } as const; // --c-fondo de cada tema (docs/diseno/direccion.md)

/** Quita el espejo (localStorage puede estar bloqueado: entonces no hay nada que quitar). */
export function olvidarTema(): void {
  try { localStorage.removeItem(CLAVE_TEMA); } catch { /* sin localStorage */ }
}

/** Pone el tema en la página: `data-tema`, el espejo para el próximo arranque y el color de la barra del navegador. */
export function aplicarTema(tema: Tema): void {
  if (tema === 'sistema') {
    delete document.documentElement.dataset.tema;
    olvidarTema();
  } else {
    document.documentElement.dataset.tema = tema;
    try { localStorage.setItem(CLAVE_TEMA, tema); } catch { /* sin localStorage */ }
  }
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    // Forzado, los dos al color elegido; con el del sistema, cada uno al suyo según su media.
    meta.content = FONDO[tema === 'sistema' ? (meta.getAttribute('media')?.includes('dark') ? 'oscuro' : 'claro') : tema];
  }
}
