import { useEffect, type KeyboardEvent, type RefObject } from 'react';

/**
 * Trampa de foco de una hoja o un diálogo: al abrirse el foco va al panel, Tab y Shift+Tab dan la vuelta entre sus botones, Escape llama a `alCerrar` y al cerrarse el foco vuelve a donde estaba.
 * Devuelve el `onKeyDown` del panel.
 */
export function useTrampaFoco(panel: RefObject<HTMLElement | null>, alCerrar: () => void) {
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    return () => antes?.focus();
  }, [panel]);
  return (e: KeyboardEvent) => {
    if (e.key === 'Escape') return alCerrar();
    if (e.key !== 'Tab' || !panel.current) return;
    const f = [...panel.current.querySelectorAll<HTMLElement>('button:not(:disabled)')];
    const primero = f[0], ultimo = f[f.length - 1], ahora = document.activeElement;
    if (!primero || !ultimo) return;
    if (e.shiftKey && (ahora === primero || ahora === panel.current)) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && ahora === ultimo) { e.preventDefault(); primero.focus(); }
  };
}
