import type { Catalogo, Ingrediente } from '../../core';
import type { EstadoApp } from './estado';

export interface FilaDespensa { ing: Ingrediente; cantidad: number; caduca: boolean }
export interface SeccionDespensa { seccion: string; filas: FilaDespensa[] }

/** Cantidad escrita a mano: número ≥ 0 con coma o punto (entero en `ud`). Error en español si no vale. */
export function leerCantidad(texto: string, unidad: Ingrediente['unidad']): { n: number } | { error: string } {
  const t = texto.trim().replace(',', '.');
  if (unidad === 'ud' ? !/^\d+$/.test(t) : !/^\d+(\.\d+)?$/.test(t)) {
    return { error: unidad === 'ud' ? 'Escribe un número entero de 0 o más.' : 'Escribe un número de 0 o más.' };
  }
  const n = Number(t);
  return Number.isFinite(n) ? { n } : { error: 'Ese número es demasiado grande.' };
}

/** Lo que hay en la despensa (cantidad > 0), por sección como la lista de la compra: orden alfabético. */
export function seccionesDespensa(e: EstadoApp, cat: Catalogo): SeccionDespensa[] {
  const caduca = new Set(e.caducaPronto);
  const secciones = new Map<string, FilaDespensa[]>();
  for (const ing of cat.ingredientes) {
    const cantidad = e.despensa[ing.id] ?? 0;
    if (!(cantidad > 0)) continue;
    const filas = secciones.get(ing.seccion) ?? [];
    secciones.set(ing.seccion, filas);
    filas.push({ ing, cantidad, caduca: caduca.has(ing.id) });
  }
  return [...secciones].sort(([a], [b]) => a.localeCompare(b, 'es')).map(([seccion, filas]) => ({ seccion, filas: filas.sort((x, y) => x.ing.nombre.localeCompare(y.ing.nombre, 'es')) }));
}

/** `caducaPronto` solo guarda ids con algo en la despensa. */
export const sinHuerfanos = <T extends Pick<EstadoApp, 'despensa' | 'caducaPronto'>>(e: T): T => {
  const caducaPronto = e.caducaPronto.filter((id) => (e.despensa[id] ?? 0) > 0);
  return caducaPronto.length === e.caducaPronto.length ? e : { ...e, caducaPronto };
};

/** Fija la cantidad. 0 quita la entrada (y su «caduca pronto»), salvo en un básico: ahí es un 0 explícito, «no tengo», y se compra. */
export function ponerCantidad(e: EstadoApp, id: string, n: number, basico = false): EstadoApp {
  const despensa = { ...e.despensa };
  if (n > 0 || basico) despensa[id] = n; else delete despensa[id];
  return sinHuerfanos({ ...e, despensa });
}

export const quitarDeDespensa = (e: EstadoApp, id: string, basico = false): EstadoApp => ponerCantidad(e, id, 0, basico);

export function marcarCaduca(e: EstadoApp, id: string, marcar: boolean): EstadoApp {
  const resto = e.caducaPronto.filter((x) => x !== id);
  return sinHuerfanos({ ...e, caducaPronto: marcar && (e.despensa[id] ?? 0) > 0 ? [...resto, id] : resto });
}

/** Básico dado por tenido = sin entrada; apagado = 0 explícito (el núcleo lo compra). */
export function darBasicoPorTenido(e: EstadoApp, id: string, tenido: boolean): EstadoApp {
  const despensa = { ...e.despensa };
  if (tenido) delete despensa[id]; else despensa[id] = 0;
  return sinHuerfanos({ ...e, despensa });
}
