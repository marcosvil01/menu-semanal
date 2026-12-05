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
  const euros = (c: ComparacionSuper) => (c.resultado.ok ? c.resultado.euros : 0);
  return [...todas.filter((c) => c.resultado.ok).sort((a, b) => euros(a) - euros(b)), ...todas.filter((c) => !c.resultado.ok)];
}
