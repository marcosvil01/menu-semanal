import { describe, expect, it } from 'vitest';
import { compararSupers, depurarPares, type ComparacionSuper } from '../../src/core/comparar';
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

const ok = (cadenas: ComparacionSuper['cadenas'], euros: number, costeIncompleto = false): ComparacionSuper =>
  ({ cadenas, resultado: { ok: true, comidas: [], compra: [], euros, costeIncompleto, avisos: [] } });

describe('depurarPares', () => {
  it('conserva el par estrictamente más barato que las dos sueltas y quita el que no lo es', () => {
    const base = [ok(['aldi'], 40), ok(['carrefour'], 45)];
    expect(depurarPares([...base, ok(['aldi', 'carrefour'], 39)])).toHaveLength(3);
    expect(depurarPares([...base, ok(['aldi', 'carrefour'], 40)])).toHaveLength(2); // igual que la mejor: no aporta
    expect(depurarPares([...base, ok(['aldi', 'carrefour'], 42)])).toHaveLength(2);
  });

  it('una suelta con coste incompleto (0 €) no tapa al par', () => {
    const r = depurarPares([ok(['aldi'], 40), ok(['dia'], 0, true), ok(['aldi', 'dia'], 41)]);
    expect(r.map((x) => x.cadenas.join('+'))).toEqual(['aldi', 'dia']); // 41 no baja de aldi (40): fuera
    const r2 = depurarPares([ok(['aldi'], 40), ok(['dia'], 0, true), ok(['aldi', 'dia'], 39)]);
    expect(r2).toHaveLength(3); // 39 baja de aldi: se queda aunque dia (incompleta) valga 0
  });

  it('un par sin ninguna suelta con coste completo se conserva', () => {
    expect(depurarPares([ok(['dia'], 0, true), ok(['aldi', 'dia'], 30)])).toHaveLength(2);
  });
});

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
