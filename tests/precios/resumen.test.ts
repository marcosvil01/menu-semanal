import { describe, expect, it } from 'vitest';
import type { Producto } from '../../src/core/types';
import { resumen } from '../../scripts/precios';

const prod = (id: string, cadena: Producto['cadena']): Producto => ({
  id, cadena, ingrediente: 'garbanzo', nombre: id, cantidad: 500,
});

describe('resumen', () => {
  it('cuenta productos con precio de hace menos de 8 días, solo cadenas del lector', () => {
    const productos = [prod('a1', 'aldi'), prod('a2', 'aldi'), prod('a3', 'aldi'), prod('k1', 'alcampo')];
    const precios = [
      { producto: 'a1', euros: 1, fecha: '2026-12-05' },
      { producto: 'a2', euros: 1, fecha: '2026-11-28' },
      { producto: 'a3', euros: 1, fecha: '2026-11-27' },
      { producto: 'k1', euros: 1, fecha: '2026-12-05' },
    ];
    expect(resumen(productos, precios, '2026-12-05')).toEqual([
      { cadena: 'aldi', mapeados: 3, recientes: 2, porcentaje: 67 },
    ]);
  });
});
