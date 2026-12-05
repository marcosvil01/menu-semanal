import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { generarSemana } from '../../src/core/generador';
import type { EntradaGenerador } from '../../src/core/modelo';
import { validarPlan } from '../../src/core/validador';
import type { AlergenoId, Catalogo, DietaId, Franja, Hueco, Persona } from '../../src/core/types';
import { catalogo } from '../fixtures/catalogo';
import { precios } from '../fixtures/precios';

const ALERGENOS: AlergenoId[] = ['gluten', 'crustaceos', 'huevo', 'pescado', 'cacahuete', 'soja', 'leche',
  'frutos_cascara', 'apio', 'mostaza', 'sesamo', 'sulfitos', 'altramuz', 'moluscos'];
const DIETAS: DietaId[] = ['vegetariana', 'vegana', 'pescetariana', 'sin_gluten', 'sin_lactosa', 'halal', 'embarazo', 'nino'];
const FRANJAS: Franja[] = ['desayuno', 'comida', 'cena'];
const IDS_ING = catalogo.ingredientes.map((i) => i.id);

const personaArb = (n: number): fc.Arbitrary<Persona> => fc.record({
  id: fc.constant(`p${n}`), nombre: fc.constant(`Persona ${n}`),
  edad: fc.integer({ min: 1, max: 80 }), racion: fc.constant(1),
  alergias: fc.uniqueArray(fc.constantFrom(...ALERGENOS), { maxLength: 3 }),
  evitar: fc.constant([] as AlergenoId[]),
  dietas: fc.uniqueArray(fc.constantFrom(...DIETAS), { maxLength: 2 }),
  noMeGusta: fc.uniqueArray(fc.constantFrom(...IDS_ING), { maxLength: 3 }),
});

// Hogar de 1-5 personas y una semana pequeña (3-7 huecos distintos, 0-3 comensales cada uno) para que cada caso sea rápido.
const casoArb = fc.integer({ min: 1, max: 5 }).chain((n) =>
  fc.tuple(
    fc.tuple(...Array.from({ length: n }, (_, i) => personaArb(i))),
    fc.uniqueArray(
      fc.record({
        dia: fc.integer({ min: 0, max: 6 }) as fc.Arbitrary<Hueco['dia']>,
        franja: fc.constantFrom(...FRANJAS),
        comensales: fc.uniqueArray(fc.integer({ min: 0, max: n - 1 }), { maxLength: 3 }).map((xs) => xs.map((x) => `p${x}`)),
      }),
      { minLength: 3, maxLength: 7, selector: (h) => `${h.dia}-${h.franja}` },
    ),
  ));

const entrada = (personas: Persona[], huecos: Hueco[]): EntradaGenerador => ({
  cat: catalogo, personas, huecos, cadenas: ['carrefour', 'aldi'], presupuesto: null, despensa: {}, caducaPronto: [],
  mes: 12, lector: precios, usuario: [], hoy: '2026-12-05',
});

describe('validarPlan', () => {
  it('detecta una tortilla para una alérgica al huevo', () => {
    const cat: Catalogo = {
      ingredientes: [{ id: 'huevo', nombre: 'Huevo', unidad: 'ud', seccion: 'x', alergenos: { huevo: 'contiene' }, alergenosRevisado: true, etiquetas: ['huevo'] }],
      recetas: [{ id: 'tortilla', nombre: 'tortilla', franjas: ['comida'], tiempoMin: 20, categoria: 'huevo',
        ingredientes: [{ ingrediente: 'huevo', cantidadPorRacion: 2, texto: '2 huevos' }], pasos: [], tanda: false, congelable: false }],
      productos: [],
    };
    const ana: Persona = { id: 'ana', nombre: 'Ana', edad: 30, racion: 1, alergias: ['huevo'], evitar: [], dietas: [], noMeGusta: [] };
    const plan = [{ dia: 0, franja: 'comida' as const, receta: 'tortilla', comensales: [{ persona: 'ana', variante: 'base', racion: 1 }] }];
    expect(validarPlan(plan, [ana], cat)).toEqual(['Lunes comida: tortilla contiene o puede contener huevo y Ana es alérgica']);
    expect(validarPlan(plan, [{ ...ana, alergias: [], dietas: ['vegana'] }], cat)).toEqual(['Lunes comida: tortilla no es compatible con la dieta vegana de Ana']);
    expect(validarPlan(plan, [{ ...ana, alergias: [], noMeGusta: ['huevo'] }], cat)).toEqual(['Lunes comida: tortilla lleva Huevo, que Ana no quiere']);
    // sin revisar = peor caso, y los ids desconocidos dan error en vez de lanzar
    const sinRevisar = { ...cat, ingredientes: [{ ...cat.ingredientes[0]!, alergenos: {}, alergenosRevisado: false }] };
    expect(validarPlan(plan, [{ ...ana, alergias: ['soja'] }], sinRevisar)).toHaveLength(1);
    expect(validarPlan(plan, [], cat)).toHaveLength(1);
    expect(validarPlan([{ ...plan[0]!, receta: 'nada' }], [ana], cat)).toHaveLength(1);
    expect(validarPlan([{ ...plan[0]!, comensales: [{ persona: 'ana', variante: 'rara', racion: 1 }] }], [ana], cat)).toHaveLength(1);
    expect(validarPlan(plan, [{ ...ana, alergias: [] }], cat)).toEqual([]);
  });
});

describe('propiedad: ningún menú ok viola alergias ni dietas', () => {
  it('300 hogares aleatorios', async () => {
    let oks = 0, total = 0;
    const t0 = Date.now();
    await fc.assert(fc.asyncProperty(casoArb, async ([personas, huecos]) => {
      const hs: Hueco[] = huecos.map((h) => ({ ...h, tiempoMax: 90 }));
      const r = await generarSemana(entrada(personas, hs), { limiteSegundos: 0.5 });
      total++;
      if (r.ok) {
        oks++;
        expect(validarPlan(r.comidas, personas, catalogo)).toEqual([]);
      } else {
        // El único error admisible es el del optimizador; si fuera del validador, detalle traería su mensaje.
        if (r.motivo === 'error') expect(r.detalle).toBe('sin solución');
      }
    }), { numRuns: 300, seed: 20261205 });
    console.info(`propiedades: ${oks}/${total} ok:true en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    expect(oks / total).toBeGreaterThanOrEqual(0.3);
  }, 240_000);
});
