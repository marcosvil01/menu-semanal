import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Catalogo } from '../../core';
import type { Almacen } from '../datos/almacen';
import type { EstadoApp } from '../datos/estado';
import type { Motor } from '../motor/motor';

export interface ContextoApp { estado: EstadoApp; cat: Catalogo; motor: Motor; hoy: string; cambiar(f: (e: EstadoApp) => EstadoApp): void }

const Contexto = createContext<ContextoApp | null>(null);

export function useApp(): ContextoApp {
  const c = useContext(Contexto);
  if (!c) throw new Error('useApp fuera de ProveedorApp');
  return c;
}

/** Guarda en el almacén tras cada cambio; si guardar falla, la app sigue y avisa. */
export function ProveedorApp({ motor, almacen, cat, hoy, inicial, children }: { motor: Motor; almacen: Almacen; cat: Catalogo; hoy: string; inicial: EstadoApp; children: ReactNode }) {
  const [estado, setEstado] = useState(inicial);
  const [falloGuardar, setFalloGuardar] = useState(false);
  const actual = useRef(inicial); // varios cambios seguidos parten del último, no del render anterior
  const cambiar = useCallback((f: (e: EstadoApp) => EstadoApp) => {
    const nuevo = f(actual.current);
    actual.current = nuevo;
    setEstado(nuevo);
    (async () => { await almacen.escribir(nuevo); setFalloGuardar(false); })().catch(() => setFalloGuardar(true));
  }, [almacen]);
  const valor = useMemo(() => ({ estado, cat, motor, hoy, cambiar }), [estado, cat, motor, hoy, cambiar]);
  return (
    <Contexto value={valor}>
      {falloGuardar && <p role="alert" className="bg-superficie p-3 text-center text-sm text-aviso">No se han podido guardar los cambios en este navegador.</p>}
      {children}
    </Contexto>
  );
}
