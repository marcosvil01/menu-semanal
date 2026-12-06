import { describe, expect, it } from 'vitest';
import { alternativas, frasesDeAlternativa } from '../../src/app/datos/alternativas';
import { ESTADO_INICIAL, type EstadoApp } from '../../src/app/datos/estado';
import { alergenosDeReceta, type Persona } from '../../src/core';
import { catalogo } from '../fixtures/catalogo';

const persona = (id: string, extra: Partial<Persona> = {}): Persona =>
  ({ id, nombre: id, edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [], ...extra });

const estado = (personas: Persona[], enSemana: string[] = []): EstadoApp => {
  const e = structuredClone(ESTADO_INICIAL);
  e.personas = personas;
  e.semana = {
    creada: '2026-12-06', lunes: '2026-11-30', cadenas: ['aldi'], fijadas: { '0-comida': 'lentejas_verduras' }, fuera: [], tachados: [], comprada: false,
    resultado: { ok: true, compra: [], euros: 0, costeIncompleto: false, avisos: [], comidas: enSemana.map((receta, i) => ({ dia: i, franja: 'cena', receta, comensales: [] })) },
  };
  return e;
};

describe('alternativas', () => {
  it('devuelve como mucho 3, sin las de la semana, de más barata a más cara', () => {
    const yaSalen = ['lentejas_verduras', 'merluza_horno'];
    const r = alternativas(estado([persona('ana')], yaSalen), catalogo, '2026-12-06', '0-comida');
    expect(r).toHaveLength(3);
    expect(r.some((x) => yaSalen.includes(x.id))).toBe(false);
    expect(r.every((x) => x.franjas.includes('comida'))).toBe(true);
    expect(alternativas(estado([persona('ana')]), catalogo, '2026-12-06', '0-comida', 50).length).toBeGreaterThan(3);
  });

  it('el orden es por coste y luego por nombre: dos llamadas con max distinto comparten el principio', () => {
    const e = estado([persona('ana')]);
    const todas = alternativas(e, catalogo, '2026-12-06', '0-comida', 50);
    expect(alternativas(e, catalogo, '2026-12-06', '0-comida', 3).map((x) => x.id)).toEqual(todas.slice(0, 3).map((x) => x.id));
  });

  it('con una persona alérgica, ninguna alternativa la incumple', () => {
    const e = estado([persona('ana', { alergias: ['leche'] })]);
    const r = alternativas(e, catalogo, '2026-12-06', '0-comida', 50);
    expect(r.length).toBeGreaterThan(0);
    for (const x of r) {
      // el núcleo elige variante si hace falta: basta con que exista una apta
      const aptas = [undefined, ...(x.variantes ?? [])].some((w) => (alergenosDeReceta(x, catalogo, w).leche ?? null) === null);
      expect(aptas, x.id).toBe(true);
    }
  });

  it('un hueco que no existe no da alternativas', () => {
    const e = estado([persona('ana')]);
    expect(alternativas(e, catalogo, '2026-12-06', '0-desayuno')).toEqual([]);
  });
});

describe('frasesDeAlternativa', () => {
  const macarrones = catalogo.recetas.find((r) => r.id === 'macarrones_tomate')!;
  it('con la variante que comería cada persona y la unión con el peor nivel', () => {
    expect(frasesDeAlternativa([persona('ana', { dietas: ['sin_gluten'] })], macarrones, catalogo).join(' ')).not.toMatch(/gluten/);
    expect(frasesDeAlternativa([persona('ana')], macarrones, catalogo).join(' ')).toMatch(/Contiene: gluten/);
    // Ana come la variante sin gluten, Luis la base: la receta contiene gluten para el hogar.
    expect(frasesDeAlternativa([persona('ana', { dietas: ['sin_gluten'] }), persona('luis')], macarrones, catalogo).join(' ')).toMatch(/Contiene: gluten/);
  });
});
