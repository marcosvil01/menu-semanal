import { describe, expect, it } from 'vitest';
import { alternativas, fijadasParaCambio } from '../../src/app/datos/alternativas';
import { cadenasDe, entradaDesdeEstado, huecosDeAjustes } from '../../src/app/datos/entrada';
import { ESTADO_INICIAL, type Clave, type EstadoApp, type SemanaGuardada } from '../../src/app/datos/estado';
import { generarSemana, type ComidaPlan, type Resultado } from '../../src/core';
import { catalogo } from '../fixtures/catalogo';

const LENTO = 60_000;
const HOY = '2026-12-06';
const claveDe = (c: ComidaPlan) => `${c.dia}-${c.franja}` as Clave;
const semanaCon = (resultado: Extract<Resultado, { ok: true }>): SemanaGuardada =>
  ({ creada: HOY, lunes: '2026-11-30', cadenas: ['aldi'], resultado, fijadas: {}, fuera: [], tachados: [], comprada: false });
const com = (dia: number, franja: 'comida' | 'cena', receta: string, sobrasDe?: { dia: number; franja: 'comida' | 'cena' }): ComidaPlan =>
  ({ dia, franja, receta, comensales: [], ...(sobrasDe ? { sobrasDe } : {}) });

describe('fijadasParaCambio', () => {
  const comidas = [com(0, 'comida', 'a'), com(0, 'cena', 'b'), com(1, 'comida', 'c', { dia: 0, franja: 'comida' }), com(1, 'cena', 'd')];
  const semana = semanaCon({ ok: true, comidas, compra: [], euros: 0, costeIncompleto: false, avisos: [] });

  it('fija la elegida y las comidas sueltas, y deja fuera el origen y las sobras de la tanda', () => {
    expect(fijadasParaCambio(semana, '1-cena', 'z')).toEqual({ '0-cena': 'b', '1-cena': 'z' });
  });

  it('si la elegida sustituye a una mitad de la tanda, la otra queda libre', () => {
    expect(fijadasParaCambio(semana, '0-comida', 'z')).toEqual({ '0-comida': 'z', '0-cena': 'b', '1-cena': 'd' });
    expect(fijadasParaCambio(semana, '1-comida', 'z')).toEqual({ '1-comida': 'z', '0-cena': 'b', '1-cena': 'd' });
  });
});

describe('cambiar una comida con tandas, con el optimizador real', () => {
  it('no deshace la tanda ni produce avisos "No hemos podido poner"', async () => {
    const e: EstadoApp = structuredClone(ESTADO_INICIAL);
    e.personas = [{ id: 'ana', nombre: 'Ana', edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] }];
    const r = await generarSemana(entradaDesdeEstado(e, catalogo, HOY, cadenasDe(e.ajustes)));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const sobras = r.comidas.find((c) => c.sobrasDe);
    expect(sobras, 'el catálogo de prueba debe dar al menos una tanda con estos ajustes').toBeDefined();
    e.semana = semanaCon(r);

    const origen = `${sobras!.sobrasDe!.dia}-${sobras!.sobrasDe!.franja}` as Clave;
    const suelta = r.comidas.find((c) => !c.sobrasDe && claveDe(c) !== origen)!;
    // Una comida suelta y la que cocina la tanda: en los dos casos, sin avisos de fijadas imposibles.
    for (const clave of [claveDe(suelta), origen]) {
      const otra = alternativas(e, catalogo, HOY, clave)[0];
      expect(otra, clave).toBeDefined();
      const entrada = { ...entradaDesdeEstado(e, catalogo, HOY, cadenasDe(e.ajustes)), huecos: huecosDeAjustes(e.ajustes, e.personas, fijadasParaCambio(e.semana, clave, otra!.id)) };
      const nueva = await generarSemana(entrada);
      expect(nueva.ok, clave).toBe(true);
      if (nueva.ok) expect(nueva.avisos.filter((a) => a.startsWith('No hemos podido poner')), clave).toEqual([]);
    }
  }, LENTO);
});
