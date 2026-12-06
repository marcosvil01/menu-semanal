import { describe, expect, it } from 'vitest';
import { costeRacionCompleto, costeRacionDe, type EntradaGenerador } from '../../src/core/modelo';
import { catalogo } from '../fixtures/catalogo';
import { precios } from '../fixtures/precios';

const entrada = (extra: Partial<EntradaGenerador> = {}): EntradaGenerador => ({
  cat: catalogo, personas: [], huecos: [], cadenas: ['aldi'], presupuesto: null, despensa: {}, caducaPronto: [], mes: 12,
  lector: precios, usuario: [], hoy: '2026-12-05', ...extra,
});
const receta = (id: string) => catalogo.recetas.find((r) => r.id === id)!;

describe('costeRacionCompleto', () => {
  it('con todos los ingredientes con precio devuelve el mismo número que costeRacionDe', () => {
    const r = receta('lentejas_verduras');
    const completo = costeRacionCompleto(entrada())(r);
    expect(completo).not.toBeNull();
    expect(completo).toBeCloseTo(costeRacionDe(entrada())(r), 10);
  });

  it('un ingrediente sin precio (chorizo) da null', () => {
    expect(costeRacionCompleto(entrada())(receta('alubias_chorizo'))).toBeNull();
  });

  it('un ingrediente opcional sin precio no lo impide', () => {
    const r = { ...receta('lentejas_verduras'), ingredientes: [...receta('lentejas_verduras').ingredientes, { ingrediente: 'chorizo', cantidadPorRacion: 10, texto: 'chorizo', opcional: true }] };
    expect(costeRacionCompleto(entrada())(r)).not.toBeNull();
  });

  it('sin ninguna oferta (ni lector ni usuario) da null', () => {
    expect(costeRacionCompleto(entrada({ lector: [] }))(receta('lentejas_verduras'))).toBeNull();
  });
});
