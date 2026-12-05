import { describe, expect, it } from 'vitest';
import type { Producto } from '../../src/core/types';
import { cargarAnteriores } from '../../scripts/precios';

const prod = (id: string): Producto => ({ id, cadena: 'aldi', ingrediente: 'garbanzo', nombre: id, cantidad: 500 });
const archivo = (precios: unknown) =>
  JSON.stringify({ formato: 'menu-semanal/precios', version: 1, generado: '2026-12-01', precios });
const a = { producto: 'a1', euros: 1, fecha: '2026-12-01' };
const b = { producto: 'a2', euros: 2, fecha: '2026-12-01' };

describe('cargarAnteriores', () => {
  it('conserva los precios de los productos conocidos (la unión de la ejecución y del catálogo)', () => {
    const r = cargarAnteriores(archivo([a, b]), [prod('a1'), prod('a2')]);
    expect(r).toEqual({ precios: [a, b], avisos: [], conservarCopia: false });
  });

  it('con una lista que no incluye todos, los demás se descartan y se pide copia', () => {
    const r = cargarAnteriores(archivo([a, b]), [prod('a1')]);
    expect(r.precios).toEqual([a]);
    expect(r.conservarCopia).toBe(true);
  });

  it('JSON no válido: sin precios, aviso y copia', () => {
    const r = cargarAnteriores('{no es json', [prod('a1')]);
    expect(r.precios).toEqual([]);
    expect(r.avisos).toHaveLength(1);
    expect(r.conservarCopia).toBe(true);
  });
});
