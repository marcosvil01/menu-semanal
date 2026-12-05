import { describe, expect, it } from 'vitest';
import { alergenosDeIngrediente, alergenosDeReceta } from '../../src/core/alergenos';
import { REGLAS_DIETA, penalizacionEvitar, varianteParaPersona } from '../../src/core/dietas';
import type { Catalogo, Ingrediente, Persona, Receta } from '../../src/core/types';
import { catalogo } from '../fixtures/catalogo';

const receta = (id: string) => catalogo.recetas.find((r) => r.id === id)!;
const persona = (extra: Partial<Persona> = {}): Persona => ({
  id: 'p', nombre: 'P', edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [], ...extra,
});
const ing = (id: string, extra: Partial<Ingrediente> = {}): Ingrediente =>
  ({ id, nombre: id, unidad: 'g', seccion: 's', alergenos: {}, alergenosRevisado: true, etiquetas: [], ...extra });
const mini = (ingredientes: Ingrediente[]): { cat: Catalogo; r: Receta } => {
  const r: Receta = {
    id: 'r', nombre: 'r', franjas: ['comida'], tiempoMin: 5, categoria: 'verdura', tanda: false, congelable: false, pasos: [],
    ingredientes: ingredientes.map((i) => ({ ingrediente: i.id, cantidadPorRacion: 1, texto: i.id })),
  };
  return { cat: { ingredientes, recetas: [r], productos: [] }, r };
};

describe('alergenosDeIngrediente', () => {
  it('revisado: devuelve los 14 con null donde no hay nada', () => {
    const m = alergenosDeIngrediente(ing('x', { alergenos: { huevo: 'contiene' } }));
    expect(Object.keys(m)).toHaveLength(14);
    expect(m.huevo).toBe('contiene');
    expect(m.apio).toBeNull();
  });
  it('sin revisar: los 14 en desconocido', () => {
    const m = alergenosDeIngrediente(ing('x', { alergenosRevisado: false, alergenos: { huevo: 'contiene' } }));
    expect(Object.values(m).every((n) => n === 'desconocido')).toBe(true);
  });
});

describe('alergenosDeReceta', () => {
  it('peor caso: contiene > desconocido > trazas', () => {
    const { cat, r } = mini([
      ing('a', { alergenos: { soja: 'trazas', apio: 'trazas', mostaza: 'contiene' } }),
      ing('b', { alergenos: { soja: 'contiene', mostaza: 'trazas' } }),
      ing('c', { alergenosRevisado: false }),
    ]);
    const m = alergenosDeReceta(r, cat);
    expect(m.soja).toBe('contiene');
    expect(m.mostaza).toBe('contiene');
    expect(m.apio).toBe('desconocido');
    const sinC = mini([ing('a', { alergenos: { apio: 'trazas' } }), ing('c', { alergenosRevisado: false })]);
    expect(alergenosDeReceta(sinC.r, sinC.cat).apio).toBe('desconocido');
  });
  it('los ingredientes opcionales cuentan', () => {
    const { cat, r } = mini([ing('a'), ing('b', { alergenos: { altramuz: 'contiene' } })]);
    r.ingredientes[1].opcional = true;
    expect(alergenosDeReceta(r, cat).altramuz).toBe('contiene');
  });
  it('la variante sustituye ingredientes', () => {
    const r = receta('macarrones_tomate');
    expect(alergenosDeReceta(r, catalogo).gluten).toBe('contiene');
    expect(alergenosDeReceta(r, catalogo, r.variantes![0]).gluten).toBeNull();
  });
  it('ingrediente inexistente: lanza', () => {
    const { cat, r } = mini([ing('a')]);
    r.ingredientes.push({ ingrediente: 'fantasma', cantidadPorRacion: 1, texto: '' });
    expect(() => alergenosDeReceta(r, cat)).toThrow(/fantasma/);
  });
});

describe('varianteParaPersona: alergias', () => {
  it('alergia a huevo excluye la tortilla', () => {
    expect(varianteParaPersona(receta('tortilla_patatas'), persona({ alergias: ['huevo'] }), catalogo)).toBeNull();
    expect(varianteParaPersona(receta('tortilla_patatas'), persona(), catalogo)).toBe('base');
  });
  it('ingrediente sin revisar: alergia a apio excluye la receta que lo usa', () => {
    expect(varianteParaPersona(receta('sopa_verduras'), persona({ alergias: ['apio'] }), catalogo)).toBeNull();
  });
  it('trazas de frutos de cáscara excluyen para alergia', () => {
    expect(varianteParaPersona(receta('tostada_chocolate'), persona({ alergias: ['frutos_cascara'] }), catalogo)).toBeNull();
  });
  it('cacahuete, mostaza, altramuz, moluscos y gelatina en catálogo propio', () => {
    for (const a of ['cacahuete', 'mostaza', 'altramuz', 'moluscos'] as const) {
      const { cat, r } = mini([ing('x', { alergenos: { [a]: 'contiene' } })]);
      expect(varianteParaPersona(r, persona({ alergias: [a] }), cat)).toBeNull();
      expect(varianteParaPersona(r, persona(), cat)).toBe('base');
    }
    const { cat, r } = mini([ing('g', { etiquetas: ['gelatina'] })]);
    expect(varianteParaPersona(r, persona({ dietas: ['vegetariana'] }), cat)).toBeNull();
    expect(varianteParaPersona(r, persona({ dietas: ['halal'] }), cat)).toBeNull();
    expect(varianteParaPersona(r, persona({ dietas: ['pescetariana'] }), cat)).toBeNull();
  });
});

describe('varianteParaPersona: dietas', () => {
  it('vegana excluye la receta con miel; vegetariana no', () => {
    expect(varianteParaPersona(receta('yogur_miel'), persona({ dietas: ['vegana'] }), catalogo)).toBeNull();
    expect(varianteParaPersona(receta('yogur_miel'), persona({ dietas: ['vegetariana'] }), catalogo)).toBe('base');
  });
  it('celíaco con pasta recibe la variante sin gluten', () => {
    const r = receta('macarrones_tomate');
    expect(varianteParaPersona(r, persona({ dietas: ['sin_gluten'] }), catalogo)).toBe(r.variantes![0]);
    expect(varianteParaPersona(r, persona({ alergias: ['gluten'] }), catalogo)).toBe(r.variantes![0]);
  });
  it('sin_gluten (sin alergias): excluye por ingrediente sin revisar y por trazas, y acepta uno limpio', () => {
    const p = persona({ dietas: ['sin_gluten'] });
    const sinRevisar = mini([ing('a'), ing('b', { alergenosRevisado: false })]);
    expect(varianteParaPersona(sinRevisar.r, p, sinRevisar.cat)).toBeNull();
    const trazas = mini([ing('a'), ing('b', { alergenos: { gluten: 'trazas' } })]);
    expect(varianteParaPersona(trazas.r, p, trazas.cat)).toBeNull();
    const limpio = mini([ing('a'), ing('b')]);
    expect(varianteParaPersona(limpio.r, p, limpio.cat)).toBe('base');
  });
  it('variante rechazada: si el sustituto es sin revisar, lleva etiqueta excluida o está en noMeGusta, devuelve null', () => {
    const caso = (sustituto: Ingrediente, p: Persona) => {
      const { cat, r } = mini([ing('base', { alergenos: { gluten: 'contiene' } })]);
      cat.ingredientes.push(sustituto);
      r.variantes = [{ id: 'v', nombre: 'v', sustituye: { base: sustituto.id } }];
      return varianteParaPersona(r, p, cat);
    };
    const celiaco = persona({ dietas: ['sin_gluten'] });
    expect(caso(ing('sust', { alergenosRevisado: false }), celiaco)).toBeNull();
    expect(caso(ing('sust', { alergenos: { gluten: 'trazas' } }), celiaco)).toBeNull();
    expect(caso(ing('sust', { etiquetas: ['cerdo'] }), persona({ dietas: ['sin_gluten', 'halal'] }))).toBeNull();
    expect(caso(ing('sust'), persona({ dietas: ['sin_gluten'], noMeGusta: ['sust'] }))).toBeNull();
    expect(caso(ing('sust'), celiaco)).not.toBeNull(); // control: un sustituto limpio sí vale
  });
  it('sin lactosa excluye lácteos', () => {
    expect(varianteParaPersona(receta('yogur_miel'), persona({ dietas: ['sin_lactosa'] }), catalogo)).toBeNull();
  });
  it('halal excluye cerdo; embarazo excluye crudo de riesgo', () => {
    expect(varianteParaPersona(receta('tostada_jamon'), persona({ dietas: ['halal'] }), catalogo)).toBeNull();
    expect(varianteParaPersona(receta('tostada_jamon'), persona({ dietas: ['embarazo'] }), catalogo)).toBeNull();
    expect(varianteParaPersona(receta('tostada_jamon'), persona({ dietas: ['vegetariana'] }), catalogo)).toBeNull();
  });
  it('niño de 3 años excluye fruto_seco_entero, de 7 no', () => {
    expect(varianteParaPersona(receta('fruta_nueces'), persona({ dietas: ['nino'], edad: 3 }), catalogo)).toBeNull();
    expect(varianteParaPersona(receta('fruta_nueces'), persona({ dietas: ['nino'], edad: 4 }), catalogo)).toBeNull();
    expect(varianteParaPersona(receta('fruta_nueces'), persona({ dietas: ['nino'], edad: 5 }), catalogo)).toBe('base');
    expect(varianteParaPersona(receta('fruta_nueces'), persona({ dietas: ['nino'], edad: 7 }), catalogo)).toBe('base');
  });
  it('menor de 5 años sin la dieta nino también excluye fruto_seco_entero (riesgo de atragantamiento)', () => {
    expect(varianteParaPersona(receta('fruta_nueces'), persona({ edad: 3 }), catalogo)).toBeNull();
    expect(varianteParaPersona(receta('fruta_nueces'), persona({ edad: 5 }), catalogo)).toBe('base');
  });
  it('noMeGusta cebolla excluye recetas con cebolla', () => {
    const p = persona({ noMeGusta: ['cebolla'] });
    expect(varianteParaPersona(receta('lentejas_verduras'), p, catalogo)).toBeNull();
    const sinCebolla = catalogo.recetas.filter((r) => !r.ingredientes.some((l) => l.ingrediente === 'cebolla'));
    expect(sinCebolla.length).toBeGreaterThan(0);
    expect(sinCebolla.every((r) => varianteParaPersona(r, p, catalogo) !== null)).toBe(true);
  });
  it('REGLAS_DIETA: avisos exactos', () => {
    expect(REGLAS_DIETA.sin_gluten.avisos).toEqual(['Comprueba que los productos indiquen «sin gluten» y cuidado con la contaminación cruzada.']);
    expect(REGLAS_DIETA.halal.avisos).toEqual(['Ingredientes compatibles, no certificado halal.']);
    expect(REGLAS_DIETA.embarazo.avisos).toEqual(['Información general (AESAN), no sustituye el consejo de tu matrona o médico.']);
  });
});

describe('penalizacionEvitar', () => {
  it('cuenta los alérgenos a evitar presentes en cualquier nivel', () => {
    const p = persona({ evitar: ['huevo', 'leche', 'soja', 'apio'] });
    expect(penalizacionEvitar(receta('tortilla_patatas'), p, catalogo)).toBe(1);
    expect(penalizacionEvitar(receta('tostada_chocolate'), p, catalogo)).toBe(2); // soja contiene + leche trazas
    expect(penalizacionEvitar(receta('sopa_verduras'), p, catalogo)).toBe(4); // caldo sin revisar: todo desconocido
    expect(penalizacionEvitar(receta('macedonia'), p, catalogo)).toBe(0);
  });
});
