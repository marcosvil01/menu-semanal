import { useRef, type ReactNode } from 'react';
import { useTrampaFoco } from './useTrampaFoco';

/** Hoja de confirmación: foco atrapado, Escape y clic fuera cierran, el foco vuelve a donde estaba. */
export function Dialogo({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const teclas = useTrampaFoco(panel, onCerrar);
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
