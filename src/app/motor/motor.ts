import type { Cadena, ComparacionSuper, EntradaGenerador, Resultado } from '../../core';
import type { Contestacion, Pedido } from './protocolo';

export interface Motor {
  generar(e: EntradaGenerador): Promise<Resultado>;
  comparar(e: Omit<EntradaGenerador, 'cadenas'>, cadenas: Cadena[], modo: 'uno' | 'hasta2'): Promise<ComparacionSuper[]>;
  cerrar(): void;
}

const TOPE_MS = 30_000;
const fabricaPorDefecto = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });

type SinId<T> = T extends unknown ? Omit<T, 'id'> : never; // Omit sobre una unión la aplana
type Pendiente = { ok: (v: Resultado | ComparacionSuper[]) => void; fallo: (e: Error) => void; reloj: ReturnType<typeof setTimeout> };

export function crearMotor(fabrica: () => Worker = fabricaPorDefecto): Motor {
  let worker: Worker | undefined;
  let siguiente = 0;
  const pendientes = new Map<number, Pendiente>();

  const rechazarTodos = (msg: string) => {
    const todos = [...pendientes.values()];
    pendientes.clear();
    for (const p of todos) { clearTimeout(p.reloj); p.fallo(new Error(msg)); }
  };
  // Descarta el Worker y rechaza todo lo pendiente: la siguiente llamada crea otro y no se encola tras un cálculo colgado.
  const reiniciar = (msg: string) => {
    worker?.terminate();
    worker = undefined;
    rechazarTodos(msg);
  };
  const obtener = () => {
    if (worker) return worker;
    const w = (worker = fabrica());
    w.onmessage = (e: MessageEvent<Contestacion>) => {
      if (w !== worker) return;
      const c = e.data, p = pendientes.get(c.id);
      if (!p) return;
      pendientes.delete(c.id);
      clearTimeout(p.reloj);
      if (c.ok) p.ok(c.valor); else p.fallo(new Error(c.error));
    };
    w.onerror = w.onmessageerror = () => { if (w === worker) reiniciar('No se ha podido preparar el optimizador.'); };
    return w;
  };

  function pedir<T extends Resultado | ComparacionSuper[]>(p: SinId<Pedido>): Promise<T> {
    const id = ++siguiente;
    return new Promise<T>((ok, fallo) => {
      const reloj = setTimeout(() => reiniciar('El optimizador ha tardado demasiado.'), TOPE_MS);
      pendientes.set(id, { ok: ok as Pendiente['ok'], fallo, reloj });
      try { obtener().postMessage({ ...p, id }); } catch { pendientes.delete(id); clearTimeout(reloj); fallo(new Error('No se ha podido preparar el optimizador.')); }
    });
  }

  return {
    generar: (entrada) => pedir<Resultado>({ tipo: 'generar', entrada }),
    comparar: (entrada, cadenas, modo) => pedir<ComparacionSuper[]>({ tipo: 'comparar', entrada, cadenas, modo }),
    cerrar() { worker?.terminate(); worker = undefined; rechazarTodos('El optimizador se ha cerrado.'); },
  };
}
