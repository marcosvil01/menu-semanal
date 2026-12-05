import { describe, expect, it } from 'vitest';
import { type ComidaPlan, necesidades, racionPorEdad, seCompra } from '../../src/core/cantidades';
import { catalogo } from '../fixtures/catalogo';

const com = (persona: string, racion: number, variante = 'base') => ({ persona, variante, racion });
const plan = (receta: string, comensales: ComidaPlan['comensales'], extra: Partial<ComidaPlan> = {}): ComidaPlan =>
  ({ dia: 0, franja: 'comida', receta, comensales, ...extra });

describe('racionPorEdad', () => {
  it('respeta los tramos y sus bordes', () => {
    expect([0, 3, 4, 8, 9, 13, 14, 40].map(racionPorEdad)).toEqual([0.5, 0.5, 0.7, 0.7, 0.85, 0.85, 1, 1]);
  });
});

describe('necesidades', () => {
  const lentejas = plan('lentejas_verduras', [com('a', 1), com('b', 1), com('n', racionPorEdad(6))]);

  it('2 adultos + niño de 6 años en lentejas: 200 x 2.7 = 540 g', () => {
    expect(necesidades([lentejas], catalogo, {}).lentejas).toBeCloseTo(540);
  });

  it('la variante suma a la sustituta y no al original', () => {
    const n = necesidades([plan('macarrones_tomate', [com('a', 1), com('c', 1, 'sin_gluten')])], catalogo, {});
    expect(n.pasta).toBeCloseTo(90);
    expect(n.pasta_sin_gluten).toBeCloseTo(90);
  });

  it('variante desconocida o receta desconocida lanzan', () => {
    expect(() => necesidades([plan('macarrones_tomate', [com('a', 1, 'nope')])], catalogo, {})).toThrow(/nope/);
    expect(() => necesidades([plan('no_existe', [com('a', 1)])], catalogo, {})).toThrow(/no_existe/);
  });

  it('la despensa resta sin bajar de 0 y omite lo cubierto', () => {
    expect(necesidades([lentejas], catalogo, { lentejas: 300 }).lentejas).toBeCloseTo(240);
    expect('lentejas' in necesidades([lentejas], catalogo, { lentejas: 9999 })).toBe(false);
  });

  it('una comida de sobras no suma', () => {
    const sobras = plan('lentejas_verduras', [com('a', 1)], { dia: 1, sobrasDe: { dia: 0, franja: 'comida' } });
    expect(necesidades([lentejas, sobras], catalogo, {}).lentejas).toBeCloseTo(540);
  });

  it('omite básicos salvo despensa explícita a 0', () => {
    const c = [plan('arroz_verduras', [com('a', 1)])];
    const sin = necesidades(c, catalogo, {});
    expect(sin.aceite_oliva).toBeUndefined();
    expect(sin.ajo).toBeUndefined();
    expect(sin.arroz).toBeCloseTo(80);
    expect(necesidades(c, catalogo, { aceite_oliva: 0 }).aceite_oliva).toBeCloseTo(10);
    expect(necesidades(c, catalogo, { aceite_oliva: 5 }).aceite_oliva).toBeUndefined();
  });
});

describe('seCompra', () => {
  it('un básico solo se compra si la despensa dice 0 explícitamente; lo demás, siempre', () => {
    const basicos = new Set(['sal']);
    expect(([{}, { sal: 5 }, { sal: 0 }] as Record<string, number>[]).map((d) => seCompra('sal', basicos, d))).toEqual([false, false, true]);
    expect(seCompra('tomate', basicos, { tomate: 500 })).toBe(true);
  });
});
