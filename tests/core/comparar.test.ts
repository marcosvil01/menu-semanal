import { describe, expect, it } from 'vitest';
import { compararSupers, depurarPares, ordenarComparacion, type ComparacionSuper } from '../../src/core/comparar';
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

// Con 1,5 s por semana el optimizador da la mejor que encuentra, no una demostrada: con el ordenador cargado
// cambia qué cadena sale más barata o si su coste queda incompleto. Los tests comprueban la regla de orden, no un ganador.
const grupo = (c: ComparacionSuper) => (!c.resultado.ok ? 2 : c.resultado.costeIncompleto ? 1 : 0);
const completo = (c: ComparacionSuper) => grupo(c) === 0;
function esperaOrdenado(r: ComparacionSuper[], entradaOrden: string[]) {
  for (let i = 1; i < r.length; i++) {
    const [a, b] = [r[i - 1]!, r[i]!];
    expect(grupo(a)).toBeLessThanOrEqual(grupo(b)); // completos, luego incompletos, luego fallidos
    if (grupo(a) === grupo(b) && grupo(a) < 2) expect(euros(a)).toBeLessThanOrEqual(euros(b));
    if (grupo(a) === 2 && grupo(b) === 2) {
      expect(entradaOrden.indexOf(a.cadenas.join('+'))).toBeLessThan(entradaOrden.indexOf(b.cadenas.join('+')));
    }
  }
}

describe('compararSupers', () => {
  it("'uno': una fila por cadena, completas por euros y después las incompletas", async () => {
    const r = await compararSupers(entrada(), ['carrefour', 'aldi', 'alcampo'], 'uno');
    expect(r.map((x) => x.cadenas[0]).sort()).toEqual(['alcampo', 'aldi', 'carrefour']);
    esperaOrdenado(r, ['carrefour', 'aldi', 'alcampo']);
  }, LENTO);

  it("'hasta2': cada par completo que queda cuesta menos que cada cadena sola completa", async () => {
    const r = await compararSupers(entrada(), ['carrefour', 'aldi'], 'hasta2');
    const solas = r.filter((x) => x.cadenas.length === 1);
    expect(solas.map((x) => x.cadenas[0]).sort()).toEqual(['aldi', 'carrefour']);
    for (const par of r.filter((x) => x.cadenas.length === 2 && completo(x))) {
      for (const x of solas.filter(completo)) expect(euros(par)).toBeLessThan(euros(x));
    }
    esperaOrdenado(r, ['carrefour', 'aldi', 'carrefour+aldi']);
  }, LENTO);

  it('una cadena sin precios no se recomienda por delante de una con coste completo', async () => {
    // carrefour vende todo pero sin ningún precio de lector: sale a 0 € con el coste incompleto
    const lector = precios.filter((x) => !x.producto.startsWith('carrefour-'));
    const r = await compararSupers(entrada({ lector }), ['carrefour', 'aldi'], 'uno');
    const carrefour = r.find((x) => x.cadenas[0] === 'carrefour')!;
    expect(carrefour.resultado).toMatchObject({ ok: true, costeIncompleto: true });
    if (completo(r.find((x) => x.cadenas[0] === 'aldi')!)) expect(r[0]!.cadenas).toEqual(['aldi']);
    esperaOrdenado(r, ['carrefour', 'aldi']);
  }, LENTO);

  it('los resultados fallidos van al final, en el orden de entrada', async () => {
    const r = await compararSupers(entrada({ presupuesto: 1 }), ['carrefour', 'aldi'], 'uno'); // 1 €: ninguna llega
    expect(r.map((x) => [x.cadenas[0], x.resultado.ok])).toEqual([['carrefour', false], ['aldi', false]]);
  }, LENTO);
});

describe('ordenarComparacion', () => {
  it('completas por euros, luego incompletas por euros, luego fallidas en el orden de entrada', () => {
    const falla = (c: ComparacionSuper['cadenas']): ComparacionSuper =>
      ({ cadenas: c, resultado: { ok: false, motivo: 'presupuesto', minimo: 50 } });
    const r = ordenarComparacion([
      falla(['lidl']), ok(['carrefour'], 45), ok(['dia'], 0, true), falla(['eroski']), ok(['aldi'], 40), ok(['mercadona'], 30, true),
    ]);
    expect(r.map((x) => x.cadenas[0])).toEqual(['aldi', 'carrefour', 'dia', 'mercadona', 'lidl', 'eroski']);
  });
});
