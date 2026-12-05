import { describe, expect, it } from 'vitest';
import { compararSupers } from '../../src/core/comparar';
import type { EntradaGenerador } from '../../src/core/modelo';
import type { Franja, Hueco, Persona } from '../../src/core/types';
import { catalogo } from '../fixtures/catalogo';
import { precios } from '../fixtures/precios';

const persona = (id: string): Persona => ({ id, nombre: id, edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] });
const huecos: Hueco[] = ([0, 1, 2, 3, 4, 5, 6] as Hueco['dia'][]).flatMap((d) =>
  (['desayuno', 'comida', 'cena'] as Franja[]).map((f) => ({ dia: d, franja: f, comensales: ['ana', 'luis'], tiempoMax: 90 })));

const entrada = (extra: Partial<Omit<EntradaGenerador, 'cadenas'>> = {}): Omit<EntradaGenerador, 'cadenas'> => ({
  cat: catalogo, personas: [persona('ana'), persona('luis')], huecos, presupuesto: null, despensa: {}, caducaPronto: [], mes: 12,
  lector: precios, usuario: [], hoy: '2026-12-05', ...extra,
});

const euros = (r: { resultado: { ok: boolean; euros?: number } }) => (r.resultado.ok ? r.resultado.euros! : NaN);
const LENTO = 60_000; // cada semana resuelve con un límite de 1,5 s

describe('compararSupers', () => {
  it("'uno': una fila por cadena, la más barata (aldi) primero y ordenadas por euros", async () => {
    const r = await compararSupers(entrada(), ['carrefour', 'aldi', 'alcampo'], 'uno');
    expect(r.map((x) => x.cadenas)).toHaveLength(3);
    expect(r[0]!.cadenas).toEqual(['aldi']);
    expect(euros(r[0]!)).toBeLessThan(euros(r[1]!));
    expect(euros(r[1]!)).toBeLessThanOrEqual(euros(r[2]!));
  }, LENTO);

  it("'hasta2': cada par que queda cuesta menos que cada cadena sola", async () => {
    const r = await compararSupers(entrada(), ['carrefour', 'aldi'], 'hasta2');
    const solas = r.filter((x) => x.cadenas.length === 1);
    expect(solas.map((x) => x.cadenas[0]).sort()).toEqual(['aldi', 'carrefour']);
    for (const par of r.filter((x) => x.cadenas.length === 2)) {
      for (const x of solas) expect(euros(par)).toBeLessThan(euros(x));
    }
    expect(r.map(euros)).toEqual([...r.map(euros)].sort((x, y) => x - y));
  }, 20_000);

  it('una cadena sin precios no se recomienda primero aunque salga más barata', async () => {
    // carrefour vende todo pero sin ningún precio de lector: sale a 0 € con el coste incompleto
    const lector = precios.filter((x) => !x.producto.startsWith('carrefour-'));
    const r = await compararSupers(entrada({ lector }), ['carrefour', 'aldi'], 'uno');
    expect(r.map((x) => x.cadenas[0])).toEqual(['aldi', 'carrefour']);
    expect(r[1]!.resultado).toMatchObject({ ok: true, costeIncompleto: true });
  }, 20_000);

  it('los resultados fallidos van al final', async () => {
    const [aldi, carrefour] = await compararSupers(entrada(), ['aldi', 'carrefour'], 'uno');
    const medio = (euros(aldi!) + euros(carrefour!)) / 2; // alcanza para aldi, no para carrefour
    const r = await compararSupers(entrada({ presupuesto: medio }), ['carrefour', 'aldi'], 'uno');
    expect(r.map((x) => [x.cadenas[0], x.resultado.ok])).toEqual([['aldi', true], ['carrefour', false]]);
  }, LENTO);
});
