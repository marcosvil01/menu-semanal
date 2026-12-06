import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

/** Hoja de confirmación: foco atrapado, Escape y clic fuera cierran, el foco vuelve a donde estaba. */
export function Dialogo({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    return () => antes?.focus();
  }, []);
  const teclas = (e: KeyboardEvent) => {
    if (e.key === 'Escape') return onCerrar();
    if (e.key !== 'Tab' || !panel.current) return;
    const f = [...panel.current.querySelectorAll<HTMLElement>('button:not(:disabled)')];
    const primero = f[0], ultimo = f[f.length - 1], ahora = document.activeElement;
    if (!primero || !ultimo) return;
    if (e.shiftKey && (ahora === primero || ahora === panel.current)) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && ahora === ultimo) { e.preventDefault(); primero.focus(); }
  };
  return (
    <div className="fixed inset-0 z-20 flex items-end bg-tinta/40" onClick={onCerrar}>
      <div
        ref={panel} role="dialog" aria-modal="true" aria-labelledby="dialogo-titulo" tabIndex={-1}
        onClick={(e) => e.stopPropagation()} onKeyDown={teclas}
        className="flex w-full flex-col gap-3 rounded-t-3xl bg-fondo p-4 outline-none"
      >
        <h2 id="dialogo-titulo" className="text-lg font-medium">{titulo}</h2>
        {children}
      </div>
    </div>
  );
}
