import { resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { configurarHighs, generarSemana } from '../../src/core';
import type { Franja, Hueco, Persona } from '../../src/core/types';
import { catalogo } from '../fixtures/catalogo';
import { precios } from '../fixtures/precios';

const persona = (id: string): Persona => ({ id, nombre: id, edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] });
const huecos: Hueco[] = (['comida', 'cena'] as Franja[]).map((franja) => ({ dia: 0, franja, comensales: ['ana', 'luis'], tiempoMax: 90 }));

// highs queda configurado para el resto del archivo (y del proceso): se restaura al terminar.
afterAll(() => configurarHighs({}));

describe('configurarHighs', () => {
  it('la siguiente carga usa locateFile para encontrar highs.wasm', async () => {
    const llamadas: string[] = [];
    const ruta = resolve('node_modules/highs/build/highs.wasm');
    configurarHighs({ locateFile: (archivo) => { llamadas.push(archivo); return ruta; } });
    const r = await generarSemana({
      cat: catalogo, personas: [persona('ana'), persona('luis')], huecos, cadenas: ['carrefour'], presupuesto: null,
      despensa: {}, caducaPronto: [], mes: 12, lector: precios, usuario: [], hoy: '2026-12-05',
    });
    expect(r.ok).toBe(true);
    expect(llamadas).toContain('highs.wasm');
  }, 30_000);
});
