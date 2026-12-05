import { generarSemana, type Resultado } from './generador';
import type { EntradaGenerador } from './modelo';
import type { Cadena } from './types';

export interface ComparacionSuper { cadenas: Cadena[]; resultado: Resultado }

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
  const euros = (c: ComparacionSuper) => (c.resultado.ok ? c.resultado.euros : Infinity);
  // Un par que no baja del mejor de sus dos cadenas sueltas no aporta nada: se descarta.
  const util = todas.filter((c) => {
    if (c.cadenas.length !== 2 || !c.resultado.ok) return true;
    const sueltas = c.cadenas.map((x) => todas.find((t) => t.cadenas.length === 1 && t.cadenas[0] === x)!);
    return !sueltas.every((t) => t.resultado.ok) || euros(c) < Math.min(...sueltas.map(euros));
  });
  // Primero los costes completos, luego los incompletos (cadenas sin precios), al final los fallidos (en orden de entrada).
  const grupo = (c: ComparacionSuper) => (!c.resultado.ok ? 2 : c.resultado.costeIncompleto ? 1 : 0);
  return util.map((c, i) => ({ c, i })).sort((x, y) => grupo(x.c) - grupo(y.c) || (grupo(x.c) === 2 ? x.i - y.i : euros(x.c) - euros(y.c))).map(({ c }) => c);
}
