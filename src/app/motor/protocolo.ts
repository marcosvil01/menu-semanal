import { compararSupers, generarSemana, type Cadena, type ComparacionSuper, type EntradaGenerador, type Resultado } from '../../core';

export type Pedido =
  | { id: number; tipo: 'generar'; entrada: EntradaGenerador }
  | { id: number; tipo: 'comparar'; entrada: Omit<EntradaGenerador, 'cadenas'>; cadenas: Cadena[]; modo: 'uno' | 'hasta2' };

export type Contestacion =
  | { id: number; ok: true; valor: Resultado | ComparacionSuper[] }
  | { id: number; ok: false; error: string };

/** Resuelve un pedido con el núcleo. Nunca rechaza: una excepción se devuelve como `ok: false`. */
export async function atender(p: Pedido): Promise<Contestacion> {
  try {
    const valor = p.tipo === 'generar' ? await generarSemana(p.entrada) : await compararSupers(p.entrada, p.cadenas, p.modo);
    return { id: p.id, ok: true, valor };
  } catch {
    return { id: p.id, ok: false, error: 'No se ha podido calcular el menú con estos datos.' };
  }
}
