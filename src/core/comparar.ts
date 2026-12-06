import { generarSemana, type Resultado } from './generador';
import type { EntradaGenerador } from './modelo';
import type { Cadena } from './types';

export interface ComparacionSuper { cadenas: Cadena[]; resultado: Resultado }

const costeCompleto = (c: ComparacionSuper | undefined) => (c?.resultado.ok && !c.resultado.costeIncompleto ? c.resultado.euros : null);

/**
 * Quita los pares que no bajan estrictamente del mejor de sus dos cadenas sueltas, que no aportan nada.
 * Solo cuentan como listón las sueltas con coste completo (una sin precios sale a 0 € y taparía todo).
 */
export function depurarPares(resultados: ComparacionSuper[]): ComparacionSuper[] {
  return resultados.filter((c) => {
    const euros = costeCompleto(c);
    if (c.cadenas.length !== 2 || euros === null) return true;
    const listones = c.cadenas.map((x) => costeCompleto(resultados.find((t) => t.cadenas.length === 1 && t.cadenas[0] === x)))
      .filter((n): n is number => n !== null);
    return listones.length === 0 || euros < Math.min(...listones);
  });
}

/**
 * Resuelve la semana con cada cadena sola (y con cada par si `modo` es 'hasta2').
 * Orden: los ok por euros ascendente y después los fallidos, en el orden de entrada.
 */
export async function compararSupers(
  e: Omit<EntradaGenerador, 'cadenas'>, disponibles: Cadena[], modo: 'uno' | 'hasta2', opciones: { limiteSegundos?: number } = {},
): Promise<ComparacionSuper[]> {
  const combinaciones: Cadena[][] = disponibles.map((c) => [c]);
  if (modo === 'hasta2') disponibles.forEach((a, i) => disponibles.slice(i + 1).forEach((b) => combinaciones.push([a, b])));
  const todas: ComparacionSuper[] = [];
  for (const cadenas of combinaciones) { // en serie: highs corre en un solo hilo
    todas.push({ cadenas, resultado: await generarSemana({ ...e, cadenas }, opciones) });
  }
  return ordenarComparacion(depurarPares(todas));
}

/** Primero los costes completos, luego los incompletos (cadenas sin precios), ambos por euros; al final los fallidos, en el orden de entrada. */
export function ordenarComparacion(resultados: ComparacionSuper[]): ComparacionSuper[] {
  const euros = (c: ComparacionSuper) => (c.resultado.ok ? c.resultado.euros : Infinity);
  const grupo = (c: ComparacionSuper) => (!c.resultado.ok ? 2 : c.resultado.costeIncompleto ? 1 : 0);
  return resultados.map((c, i) => ({ c, i })).sort((x, y) => grupo(x.c) - grupo(y.c) || (grupo(x.c) === 2 ? x.i - y.i : euros(x.c) - euros(y.c))).map(({ c }) => c);
}
