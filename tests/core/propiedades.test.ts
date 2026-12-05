import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { REGLAS_DIETA, varianteParaPersona } from '../../src/core/dietas';
import { generarSemana } from '../../src/core/generador';
import type { EntradaGenerador } from '../../src/core/modelo';
import { validarPlan } from '../../src/core/validador';
import type { ComidaPlan } from '../../src/core/cantidades';
import type { AlergenoId, Catalogo, DietaId, EtiquetaIng, Franja, Hueco, Ingrediente, Persona } from '../../src/core/types';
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
        // Fijar a veces la receta con variante (macarrones) para que la prueba recorra las variantes.
        fijada: fc.constantFrom(undefined, undefined, 'macarrones_tomate'),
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
    expect(validarPlan(plan, [ana], cat)).toEqual(['Lunes comida: tortilla contiene o puede contener huevo y Ana tiene alergia']);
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
  const ana: Persona = { id: 'ana', nombre: 'Ana', edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] };
  const sirve = (receta: string, variante = 'base', persona = 'ana', extra: Partial<ComidaPlan> = {}): ComidaPlan =>
    ({ dia: 0, franja: 'comida', receta, comensales: [{ persona, variante, racion: 1 }], ...extra });

  it('la variante se aplica antes de comprobar: sin_gluten con su variante vale, con la base no', () => {
    const celiaca: Persona = { ...ana, dietas: ['sin_gluten'] };
    expect(validarPlan([sirve('macarrones_tomate', 'sin_gluten')], [celiaca], catalogo)).toEqual([]);
    expect(validarPlan([sirve('macarrones_tomate')], [celiaca], catalogo))
      .toEqual(['Lunes comida: Macarrones con tomate no es compatible con la dieta sin_gluten de Ana']);
  });

  // Mini catálogo: la pasta sustituta aún puede llevar soja.
  const miniCat: Catalogo = {
    ingredientes: [
      { id: 'pasta', nombre: 'Pasta', unidad: 'g', seccion: 'x', alergenos: { gluten: 'contiene' }, alergenosRevisado: true, etiquetas: [] },
      { id: 'pasta_rara', nombre: 'Pasta rara', unidad: 'g', seccion: 'x', alergenos: { soja: 'trazas' }, alergenosRevisado: true, etiquetas: [] },
    ],
    recetas: [{ id: 'pasta_sustituida', nombre: 'pasta', franjas: ['comida'], tiempoMin: 10, categoria: 'pasta_arroz',
      ingredientes: [{ ingrediente: 'pasta', cantidadPorRacion: 80, texto: 'pasta' }], pasos: [], tanda: true, congelable: false,
      variantes: [{ id: 'rara', nombre: 'Rara', sustituye: { pasta: 'pasta_rara' } }] }],
    productos: [],
  };

  it('el sustituto de una variante también se comprueba', () => {
    const alergica: Persona = { ...ana, alergias: ['soja'] };
    expect(validarPlan([sirve('pasta_sustituida', 'rara')], [alergica], miniCat))
      .toEqual(['Lunes comida: pasta contiene o puede contener soja y Ana tiene alergia']);
    expect(validarPlan([sirve('pasta_sustituida')], [alergica], miniCat)).toEqual([]); // la base no lleva soja
  });

  it('en una tanda se comprueban los comensales de las sobras', () => {
    const luis: Persona = { ...ana, id: 'luis', nombre: 'Luis', alergias: ['gluten'] };
    const cocinada: ComidaPlan = { dia: 0, franja: 'comida', receta: 'pasta_sustituida',
      comensales: [{ persona: 'ana', variante: 'base', racion: 1 }, { persona: 'luis', variante: 'rara', racion: 1 }] };
    const sobras: ComidaPlan = { dia: 1, franja: 'comida', receta: 'pasta_sustituida', sobrasDe: { dia: 0, franja: 'comida' },
      comensales: [{ persona: 'luis', variante: 'base', racion: 1 }] };
    expect(validarPlan([cocinada], [ana, luis], miniCat)).toEqual([]); // Luis come la variante sin gluten
    expect(validarPlan([cocinada, sobras], [ana, luis], miniCat))
      .toEqual(['Martes comida: pasta contiene o puede contener gluten y Luis tiene alergia']);
  });

  it('con datos malos falla cerrado: error, no excepción ni silencio', () => {
    const plan = [sirve('macarrones_tomate')];
    expect(validarPlan(plan, [{ ...ana, dietas: ['keto' as DietaId] }], catalogo)[0]).toContain("dieta desconocida 'keto'");
    expect(validarPlan(plan, [{ ...ana, dietas: ['constructor' as DietaId] }], catalogo)[0]).toContain('dieta desconocida');
    expect(validarPlan(plan, [{ ...ana, alergias: ['polen' as AlergenoId] }], catalogo)[0]).toContain("alérgeno desconocido 'polen'");
    expect(validarPlan(plan, [ana, { ...ana, nombre: 'Otra' }], catalogo)[0]).toContain('mismo id');
  });

  it('un menor de 5 años no come frutos secos enteros aunque no tenga la dieta nino', () => {
    const peque: Persona = { ...ana, edad: 3 };
    expect(validarPlan([sirve('fruta_nueces')], [peque], catalogo))
      .toEqual(['Lunes comida: Bol de fruta con nueces lleva frutos secos enteros y Ana tiene menos de 5 años']);
    expect(validarPlan([sirve('fruta_nueces')], [{ ...peque, edad: 5 }], catalogo)).toEqual([]);
  });

  it('para cada dieta, el validador rechaza al menos todo lo que rechaza REGLAS_DIETA', () => {
    const ETIQUETAS: EtiquetaIng[] = ['carne', 'cerdo', 'pescado', 'marisco', 'huevo', 'lacteo', 'lactosa', 'miel', 'gelatina',
      'alcohol', 'origen_animal', 'pescado_alto_mercurio', 'crudo_riesgo', 'fruto_seco_entero'];
    // Un ingrediente sintético por etiqueta y por alérgeno (en cada nivel), en una receta de un solo ingrediente.
    const sinteticos: Ingrediente[] = [
      ...ETIQUETAS.map((e): Ingrediente => ({ id: `e_${e}`, nombre: e, unidad: 'g', seccion: 'x', alergenos: {}, alergenosRevisado: true, etiquetas: [e] })),
      ...ALERGENOS.flatMap((a) => (['contiene', 'trazas', 'desconocido'] as const).map((n): Ingrediente =>
        ({ id: `a_${a}_${n}`, nombre: a, unidad: 'g', seccion: 'x', alergenos: { [a]: n }, alergenosRevisado: true, etiquetas: [] }))),
    ];
    for (const d of DIETAS) {
      let rechazadas = 0;
      for (const ing of sinteticos) {
        const cat: Catalogo = { ingredientes: [ing], productos: [], recetas: [{ id: 'r', nombre: 'r', franjas: ['comida'], tiempoMin: 5,
          categoria: 'verdura', ingredientes: [{ ingrediente: ing.id, cantidadPorRacion: 1, texto: '' }], pasos: [], tanda: false, congelable: false }] };
        const p: Persona = { ...ana, dietas: [d] };
        if (varianteParaPersona(cat.recetas[0]!, p, cat) !== null) continue;
        rechazadas++;
        expect(validarPlan([sirve('r')], [p], cat), `${d} con ${ing.id}`).not.toEqual([]);
      }
      expect(rechazadas, d).toBeGreaterThan(0); // la comprobación no es vacía para ninguna dieta
    }
  });
});

describe('generarSemana + validador', () => {
  it('si el generador se equivoca, el validador impide entregar el menú', async () => {
    const original = REGLAS_DIETA.vegana.excluirEtiquetas;
    REGLAS_DIETA.vegana.excluirEtiquetas = []; // simula un fallo en dietas.ts: la vegana pasa por buena todo
    try {
      const vegana: Persona = { id: 'p0', nombre: 'Vera', edad: 30, racion: 1, alergias: [], evitar: [], dietas: ['vegana'], noMeGusta: [] };
      const huecos: Hueco[] = [{ dia: 0, franja: 'comida', comensales: ['p0'], tiempoMax: 90 }];
      const r = await generarSemana(entrada([vegana], huecos), { limiteSegundos: 0.5 });
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.motivo).toBe('error');
        // la receta elegida es la más barata, no importa cuál: lleva algo animal
        if (r.motivo === 'error') expect(r.detalle).toMatch(/Lunes comida: .* no es compatible con la dieta vegana de Vera/);
      }
    } finally {
      REGLAS_DIETA.vegana.excluirEtiquetas = original;
    }
  }, 20_000);
});

describe('generarSemana con tandas', () => {
  it('una tanda entregada (cocinada + sobras) pasa el validador', async () => {
    // Con una sola receta de comida, cubrir dos comidas solo es posible cocinando una tanda.
    const cat = { ...catalogo, recetas: catalogo.recetas.filter((r) => r.id === 'lentejas_verduras') };
    const luis: Persona = { id: 'p1', nombre: 'Luis', edad: 30, racion: 1, alergias: ['gluten'], evitar: [], dietas: [], noMeGusta: [] };
    const huecos: Hueco[] = [0, 1].map((dia) => ({ dia: dia as Hueco['dia'], franja: 'comida', comensales: ['p1'], tiempoMax: 90 }));
    const r = await generarSemana({ ...entrada([luis], huecos), cat }, { limiteSegundos: 0.5 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.comidas.filter((c) => c.sobrasDe)).toHaveLength(1);
      expect(validarPlan(r.comidas, [luis], cat)).toEqual([]);
    }
  }, 20_000);
});

describe('propiedad: ningún menú ok viola alergias ni dietas', () => {
  it('300 hogares aleatorios', async () => {
    let oks = 0, total = 0, conVariante = 0;
    await fc.assert(fc.asyncProperty(casoArb, async ([personas, huecos]) => {
      const hs: Hueco[] = huecos.map(({ fijada, ...h }) => ({ ...h, tiempoMax: 90, ...(fijada ? { fijada } : {}) }));
      const r = await generarSemana(entrada(personas, hs), { limiteSegundos: 0.5 });
      total++;
      if (r.ok) {
        oks++;
        // Redundante por construcción (generarSemana ya valida); protege si se quita esa llamada.
        expect(validarPlan(r.comidas, personas, catalogo)).toEqual([]);
        for (const c of r.comidas) {
          if (c.comensales.some((x) => x.variante !== 'base')) conVariante++;
          // Comen justo los del hueco; la comida cocinada de una tanda, también los del hueco de las sobras.
          const de = (dia: number, franja: Franja) => hs.find((h) => h.dia === dia && h.franja === franja)!.comensales;
          const sobras = r.comidas.find((s) => s.sobrasDe?.dia === c.dia && s.sobrasDe.franja === c.franja);
          expect(c.comensales.map((x) => x.persona)).toEqual([...de(c.dia, c.franja), ...(sobras ? de(sobras.dia, sobras.franja) : [])]);
        }
      } else {
        // Solo vale un fallo del optimizador (lento o roto): los huecos imposibles ya no dan error, y el validador traería su mensaje.
        if (r.motivo === 'error') expect(r.detalle).toMatch(/^el optimizador/);
      }
    }), { numRuns: 300, seed: 20261205 });
    expect(oks / total).toBeGreaterThanOrEqual(0.3);
    expect(conVariante).toBeGreaterThan(0); // si no, la prueba no recorre las variantes
  }, 240_000);
});
