import { describe, expect, it } from 'vitest';
import { ofertas } from '../../src/core/precios';
import type { PrecioUsuario } from '../../src/core/types';
import { catalogo } from '../fixtures/catalogo';
import { PRODUCTO_ANTIGUO, precios } from '../fixtures/precios';

const HOY = '2026-12-05';

describe('ofertas', () => {
  it('lector: devuelve los productos de la cadena con su precio', () => {
    const r = ofertas('lentejas', 'carrefour', catalogo, precios, [], HOY);
    expect(r.map((o) => [o.producto, o.cantidad, o.euros, o.fuente, o.antiguo])).toEqual([
      ['carrefour-lentejas-500', 500, 2, 'lector', false],
      ['carrefour-lentejas-1000', 1000, 3.5, 'lector', false],
    ]);
  });

  it('usuario gana al lector y solo devuelve ese nivel', () => {
    const u: PrecioUsuario[] = [{ cadena: 'carrefour', ingrediente: 'lentejas', euros: 1.8, cantidad: 500, fecha: '2026-12-04' }];
    const r = ofertas('lentejas', 'carrefour', catalogo, precios, u, HOY);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ producto: 'usuario:lentejas:carrefour:500', fuente: 'usuario', euros: 1.8, cantidad: 500 });
    // el precio de otra cadena no cuenta
    expect(ofertas('lentejas', 'aldi', catalogo, precios, u, HOY).every((o) => o.fuente === 'lector')).toBe(true);
  });

  it('precios de usuario en dos cantidades dan dos ofertas con id distinto', () => {
    const u: PrecioUsuario[] = [
      { cadena: 'carrefour', ingrediente: 'lentejas', euros: 1.8, cantidad: 500, fecha: '2026-12-04' },
      { cadena: 'carrefour', ingrediente: 'lentejas', euros: 3.2, cantidad: 1000, fecha: '2026-12-04' },
    ];
    const ids = ofertas('lentejas', 'carrefour', catalogo, precios, u, HOY).map((o) => o.producto);
    expect(ids).toEqual(['usuario:lentejas:carrefour:500', 'usuario:lentejas:carrefour:1000']);
    expect(new Set(ids).size).toBe(2);
  });

  it('precio de más de 21 días es antiguo; 21 justos no', () => {
    expect(ofertas('arroz', 'alcampo', catalogo, precios, [], HOY).find((o) => o.producto === PRODUCTO_ANTIGUO)?.antiguo).toBe(true);
    const u = (fecha: string): PrecioUsuario[] => [{ cadena: 'aldi', ingrediente: 'sal', euros: 1, cantidad: 1000, fecha }];
    expect(ofertas('sal', 'aldi', catalogo, [], u('2026-11-14'), HOY)[0]!.antiguo).toBe(false);
    expect(ofertas('sal', 'aldi', catalogo, [], u('2026-11-13'), HOY)[0]!.antiguo).toBe(true);
  });

  it('con varios precios de un producto usa el último y salta productos sin precio', () => {
    const l = [{ producto: 'carrefour-lentejas-500', euros: 9, fecha: '2026-10-01' }, { producto: 'carrefour-lentejas-500', euros: 2.2, fecha: '2026-12-02' }];
    const r = ofertas('lentejas', 'carrefour', catalogo, l, [], HOY);
    expect(r.map((o) => [o.producto, o.euros])).toEqual([['carrefour-lentejas-500', 2.2]]);
  });

  it('cadena sin productos del ingrediente: estimado con la mediana de las demás', () => {
    const r = ofertas('lentejas', 'mercadona', catalogo, precios, [], HOY);
    expect(r).toHaveLength(1);
    const o = r[0]!;
    expect(o).toMatchObject({ producto: 'estimado:lentejas:mercadona', cadena: 'mercadona', fuente: 'estimado', cantidad: 750, fecha: '2026-12-01', antiguo: false });
    // medianas calculadas a mano: €/g {0,002975; 0,0034; 0,0035; 0,003675; 0,004; 0,0042} -> 0,0035875; cantidad 750
    expect(o.euros).toBe(2.69);
  });

  it('estimado hereda la fecha más antigua y por tanto puede ser antiguo', () => {
    const r = ofertas('arroz', 'mercadona', catalogo, precios, [], HOY);
    expect(r[0]).toMatchObject({ fuente: 'estimado', fecha: '2026-11-01', antiguo: true });
  });

  it('descarta precios NaN o negativos (usuario, lector y orientativo)', () => {
    const u = (euros: number): PrecioUsuario[] => [{ cadena: 'carrefour', ingrediente: 'lentejas', euros, cantidad: 500, fecha: '2026-12-04' }];
    // un precio de usuario roto no tapa al lector
    expect(ofertas('lentejas', 'carrefour', catalogo, precios, u(NaN), HOY).every((o) => o.fuente === 'lector')).toBe(true);
    expect(ofertas('lentejas', 'carrefour', catalogo, precios, u(-1), HOY).every((o) => o.fuente === 'lector')).toBe(true);
    expect(ofertas('lentejas', 'carrefour', catalogo, precios, [{ ...u(1)[0]!, cantidad: 0 }], HOY).every((o) => o.fuente === 'lector')).toBe(true);
    // un precio de lector roto se ignora: vale el último correcto
    const l = [{ producto: 'carrefour-lentejas-500', euros: 2.2, fecha: '2026-12-01' }, { producto: 'carrefour-lentejas-500', euros: NaN, fecha: '2026-12-03' },
      { producto: 'carrefour-lentejas-1000', euros: -3, fecha: '2026-12-03' }];
    expect(ofertas('lentejas', 'carrefour', catalogo, l, [], HOY).map((o) => [o.producto, o.euros])).toEqual([['carrefour-lentejas-500', 2.2]]);
    const roto = { ...catalogo, ingredientes: catalogo.ingredientes.map((i) => (i.id === 'gambas'
      ? { ...i, precioOrientativo: { euros: Number.NaN, cantidad: 250, fecha: '2026-12-01' } } : i)) };
    expect(ofertas('gambas', 'carrefour', roto, precios, [], HOY)).toEqual([]);
  });

  it('una fecha que no es yyyy-mm-dd cuenta como antigua', () => {
    const u = (fecha: string): PrecioUsuario[] => [{ cadena: 'aldi', ingrediente: 'sal', euros: 1, cantidad: 1000, fecha }];
    expect(ofertas('sal', 'aldi', catalogo, [], u('ayer'), HOY)[0]!.antiguo).toBe(true);
    expect(ofertas('sal', 'aldi', catalogo, [], u('12/04/2026'), HOY)[0]!.antiguo).toBe(true);
    expect(ofertas('sal', 'aldi', catalogo, [], u('2026-12-04'), HOY)[0]!.antiguo).toBe(false);
  });

  it('orientativo cuando no hay nada mejor y vacío si tampoco', () => {
    expect(ofertas('gambas', 'carrefour', catalogo, precios, [], HOY)).toEqual([
      { producto: 'orientativo:gambas', cadena: 'carrefour', cantidad: 250, euros: 6.5, fuente: 'orientativo', fecha: '2026-12-01', antiguo: false },
    ]);
    expect(ofertas('chorizo', 'carrefour', catalogo, precios, [], HOY)).toEqual([]);
    expect(ofertas('vino_blanco', 'mercadona', catalogo, precios, [], HOY)).toEqual([]);
  });
});
