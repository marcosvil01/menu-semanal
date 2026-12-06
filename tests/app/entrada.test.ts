import { describe, expect, it } from 'vitest';
import { entradaDesdeEstado, hayPreciosReales, huecosDeAjustes, lunesDe } from '../../src/app/datos/entrada';
import { ESTADO_INICIAL, type EstadoApp } from '../../src/app/datos/estado';
import { alergenosDeReceta, generarSemana, type Persona } from '../../src/core';
import { catalogo } from '../fixtures/catalogo';
import { precios } from '../fixtures/precios';

const persona = (id: string, extra: Partial<Persona> = {}): Persona =>
  ({ id, nombre: id, edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [], ...extra });
const ajustes = () => structuredClone(ESTADO_INICIAL.ajustes);
const LENTO = 60_000; // generarSemana resuelve con un límite de 1,5 s

describe('lunesDe', () => {
  it('un domingo vuelve al lunes anterior; un lunes se queda igual', () => {
    expect(lunesDe('2026-12-06')).toBe('2026-11-30');
    expect(lunesDe('2026-11-30')).toBe('2026-11-30');
    expect(lunesDe('2026-12-02')).toBe('2026-11-30');
  });
});

describe('huecosDeAjustes', () => {
  const ps = [persona('ana'), persona('luis')];

  it('comida y cena los 7 días son 14 huecos ordenados por día y franja', () => {
    const h = huecosDeAjustes(ajustes(), ps, {});
    expect(h).toHaveLength(14);
    expect(h.slice(0, 3).map((x) => [x.dia, x.franja])).toEqual([[0, 'comida'], [0, 'cena'], [1, 'comida']]);
    expect(h.every((x) => x.comensales.join() === 'ana,luis')).toBe(true);
  });

  it('el finde usa su propio tiempo', () => {
    const a = { ...ajustes(), tiempoEntreSemana: 20, tiempoFinde: 75 };
    const h = huecosDeAjustes(a, ps, {});
    expect(h.filter((x) => x.dia < 5).every((x) => x.tiempoMax === 20)).toBe(true);
    expect(h.filter((x) => x.dia >= 5).every((x) => x.tiempoMax === 75)).toBe(true);
  });

  it('una comida fijada aparece en su hueco y en ningún otro', () => {
    const h = huecosDeAjustes(ajustes(), ps, { '2-cena': 'yogur_miel' });
    expect(h.filter((x) => x.fijada !== undefined).map((x) => [x.dia, x.franja, x.fijada])).toEqual([[2, 'cena', 'yogur_miel']]);
  });
});

describe('entradaDesdeEstado', () => {
  it('copia presupuesto, despensa, precios y mes', () => {
    const e: EstadoApp = {
      ...structuredClone(ESTADO_INICIAL), personas: [persona('ana')], despensa: { lentejas: 500 }, preciosPersonales: precios,
      preciosUsuario: [{ cadena: 'aldi', ingrediente: 'lentejas', euros: 1.2, cantidad: 500, fecha: '2026-12-01' }],
    };
    e.ajustes.presupuesto = 80;
    const r = entradaDesdeEstado(e, catalogo, '2026-12-06', ['aldi']);
    expect(r).toMatchObject({ presupuesto: 80, despensa: { lentejas: 500 }, caducaPronto: [], mes: 12, hoy: '2026-12-06', cadenas: ['aldi'] });
    expect(r.lector).toBe(e.preciosPersonales);
    expect(r.usuario).toBe(e.preciosUsuario);
    expect(hayPreciosReales(e)).toBe(true);
    expect(hayPreciosReales(structuredClone(ESTADO_INICIAL))).toBe(false);
  });

  // Review Focus 1. El catálogo de prueba no tiene 'cacahuete' en ningún ingrediente (el test no probaría nada),
  // así que se usa 'leche', que sí está en recetas del catálogo.
  it('conserva las alergias y el generador no sirve ningún plato con ese alérgeno', async () => {
    const e = structuredClone(ESTADO_INICIAL);
    e.personas = [persona('ana', { alergias: ['leche'] }), persona('luis')];
    e.ajustes.comidas = { desayuno: Array(7).fill(false), comida: [true, true, false, false, false, false, false], cena: [true, true, false, false, false, false, false] };
    const entrada = entradaDesdeEstado(e, catalogo, '2026-12-06', ['aldi']);
    expect(entrada.huecos).toHaveLength(4);
    expect(entrada.personas[0]!.alergias).toEqual(['leche']);

    const conLeche = catalogo.recetas.filter((r) => alergenosDeReceta(r, catalogo).leche != null);
    expect(conLeche.length).toBeGreaterThan(0); // si no, la comprobación de abajo no prueba nada

    const r = await generarSemana(entrada);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.comidas).toHaveLength(4);
    for (const c of r.comidas) {
      const receta = catalogo.recetas.find((x) => x.id === c.receta)!;
      const ana = c.comensales.find((m) => m.persona === 'ana')!;
      const variante = receta.variantes?.find((v) => v.id === ana.variante);
      expect(alergenosDeReceta(receta, catalogo, variante).leche ?? null).toBeNull();
    }
  }, LENTO);
});

describe('entradaDesdeEstado: caducaPronto', () => {
  it('solo pasa ids con algo en la despensa', () => {
    const e: EstadoApp = { ...structuredClone(ESTADO_INICIAL), despensa: { lentejas: 500, huevo: 0 }, caducaPronto: ['lentejas', 'huevo', 'cebolla'] };
    expect(entradaDesdeEstado(e, catalogo, '2026-12-06', ['aldi']).caducaPronto).toEqual(['lentejas']);
  });
});
