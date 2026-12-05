import { describe, expect, it } from 'vitest';
import { crearArchivoPrecios, leerPreciosPersonales } from '../../src/core/preciosPersonales';
import type { PrecioLector } from '../../src/core/types';
import { catalogo } from '../fixtures/catalogo';

const A = 'alcampo-arroz-1000';
const B = 'carrefour-arroz-1000';
const MENSAJE = 'El archivo no es de precios de menu-semanal (o es de otra versión).';
const archivo = (precios: unknown) => ({ formato: 'menu-semanal/precios', version: 1, generado: '2026-12-05', precios });

describe('crearArchivoPrecios', () => {
  it('deja el más reciente por producto y ordena', () => {
    const f = crearArchivoPrecios(
      [
        { producto: B, euros: 1.2, fecha: '2026-12-01' },
        { producto: A, euros: 1.5, fecha: '2026-11-01' },
        { producto: A, euros: 1.1, fecha: '2026-12-03' },
        { producto: A, euros: 9, fecha: '2026-12-02' },
      ],
      '2026-12-05',
    );
    expect(f).toEqual({
      formato: 'menu-semanal/precios',
      version: 1,
      generado: '2026-12-05',
      precios: [
        { producto: A, euros: 1.1, fecha: '2026-12-03' },
        { producto: B, euros: 1.2, fecha: '2026-12-01' },
      ],
    });
  });
});

describe('leerPreciosPersonales', () => {
  it('ida y vuelta', () => {
    const p: PrecioLector[] = [
      { producto: A, euros: 1.1, fecha: '2026-12-03' },
      { producto: B, euros: 1.2, fecha: '2026-12-01' },
    ];
    expect(leerPreciosPersonales(crearArchivoPrecios(p, '2026-12-05'), catalogo)).toEqual({ precios: p, errores: [] });
  });

  it('si un producto viene repetido deja el de fecha mayor', () => {
    const nuevo = { producto: A, euros: 1.1, fecha: '2026-12-03' };
    const r = leerPreciosPersonales(archivo([nuevo, { producto: A, euros: 9, fecha: '2026-11-01' }]), catalogo);
    expect(r).toEqual({ precios: [nuevo], errores: [] });
  });

  it('rechaza otro formato, otra versión, null, string', () => {
    for (const d of [{ ...archivo([]), formato: 'otro' }, { ...archivo([]), version: 2 }, null, 'texto', 3, [], undefined]) {
      expect(leerPreciosPersonales(d, catalogo)).toEqual({ precios: [], errores: [MENSAJE] });
    }
  });

  it('descarta entradas malas y conserva las buenas', () => {
    const buena = { producto: A, euros: 1.5, fecha: '2026-12-05' };
    const malas = [
      { ...buena, euros: -1 }, { ...buena, euros: NaN }, { ...buena, euros: 0 }, { ...buena, euros: 1000 },
      { ...buena, euros: '1.5' }, { ...buena, producto: 'no-existe' }, { ...buena, fecha: '2026-12-05T10:00:00Z' },
      { ...buena, fecha: '05/12/2026' }, null,
    ];
    const r = leerPreciosPersonales(archivo([...malas, buena]), catalogo);
    expect(r.precios).toEqual([buena]);
    expect(r.errores).toHaveLength(malas.length);
    r.errores.forEach((e, i) => expect(e).toMatch(new RegExp(`^Entrada ${i}: `)));
  });

  it('rechaza precios que no es lista y más de 20 000 entradas', () => {
    expect(leerPreciosPersonales(archivo('x'), catalogo)).toMatchObject({ precios: [], errores: [expect.any(String)] });
    const buena = { producto: A, euros: 1, fecha: '2026-12-05' };
    expect(leerPreciosPersonales(archivo(Array(20001).fill(buena)), catalogo)).toMatchObject({ precios: [], errores: [expect.any(String)] });
    expect(leerPreciosPersonales(archivo(Array(20000).fill(buena)), catalogo)).toEqual({ precios: [buena], errores: [] }); // 20 000 entradas se aceptan (repetidas, se queda una)
  });

  it('muchos errores se resumen', () => {
    const r = leerPreciosPersonales(archivo(Array(50).fill(null)), catalogo);
    expect(r.precios).toEqual([]);
    expect(r.errores).toHaveLength(21);
    expect(r.errores[20]).toBe('… y 30 más');
  });
});
