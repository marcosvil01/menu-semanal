import { describe, expect, it } from 'vitest';
import { generarSemana, type Resultado } from '../../src/core/generador';
import type { EntradaGenerador } from '../../src/core/modelo';
import type { Franja, Hueco, Persona } from '../../src/core/types';
import { catalogo } from '../fixtures/catalogo';
import { precios } from '../fixtures/precios';

const persona = (id: string, extra: Partial<Persona> = {}): Persona => ({
  id, nombre: id, edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [], ...extra,
});
const hueco = (dia: Hueco['dia'], franja: Franja, comensales: string[], tiempoMax = 90, fijada?: string): Hueco =>
  ({ dia, franja, comensales, tiempoMax, ...(fijada ? { fijada } : {}) });

const DIAS = [0, 1, 2, 3, 4, 5, 6] as Hueco['dia'][];
const semana = (comensales = ['ana', 'luis']): Hueco[] =>
  DIAS.flatMap((d) => (['desayuno', 'comida', 'cena'] as Franja[]).map((f) => hueco(d, f, comensales)));

const entrada = (extra: Partial<EntradaGenerador> = {}): EntradaGenerador => ({
  cat: catalogo, personas: [persona('ana'), persona('luis')], huecos: semana(),
  cadenas: ['carrefour', 'aldi'], presupuesto: null, despensa: {}, caducaPronto: [], mes: 12,
  lector: precios, usuario: [], hoy: '2026-12-05', ...extra,
});

function ok(r: Resultado) {
  if (!r.ok) throw new Error(`se esperaba ok: ${JSON.stringify(r)}`);
  return r;
}

const LENTO = 20_000; // cada semana completa resuelve con un límite de 1,5 s

describe('generarSemana', () => {
  it('semana de 2 adultos: 21 comidas, sin repetir comidas/cenas salvo sobras, desayunos ≤ 3', async () => {
    const r = ok(await generarSemana(entrada()));
    expect(r.comidas).toHaveLength(21);
    const cocinadas = r.comidas.filter((c) => c.franja !== 'desayuno' && !c.sobrasDe).map((c) => c.receta);
    expect(new Set(cocinadas).size).toBe(cocinadas.length);
    for (const c of r.comidas.filter((x) => x.sobrasDe)) {
      expect(r.comidas).toContainEqual(expect.objectContaining({ ...c.sobrasDe, receta: c.receta }));
    }
    const desayunos = new Map<string, number>();
    for (const c of r.comidas.filter((x) => x.franja === 'desayuno')) desayunos.set(c.receta, (desayunos.get(c.receta) ?? 0) + 1);
    expect(Math.max(...desayunos.values())).toBeLessThanOrEqual(3);
    const dos = [{ persona: 'ana', variante: 'base', racion: 1 }, { persona: 'luis', variante: 'base', racion: 1 }];
    for (const c of r.comidas) {
      // la comida cocinada de una tanda lleva también a los comensales de las sobras
      const tanda = r.comidas.some((s) => s.sobrasDe?.dia === c.dia && s.sobrasDe.franja === c.franja);
      expect(c.comensales).toEqual(tanda ? [...dos, ...dos] : dos);
    }
    expect(r.compra.length).toBeGreaterThan(0);
    expect(r.euros).toBeCloseTo(r.compra.reduce((s, c) => s + (c.euros ?? 0), 0), 2);
    expect(r.avisos).toContain('Precios orientativos: revisa en tienda.');
    expect(r.avisos.join(' ')).not.toMatch(/seguro/i);
  }, LENTO);

  it('una receta fijada aparece en su hueco', async () => {
    const huecos = semana();
    huecos[5] = hueco(1, 'cena', ['ana', 'luis'], 90, 'gazpacho');
    const r = ok(await generarSemana(entrada({ huecos })));
    expect(r.comidas.find((c) => c.dia === 1 && c.franja === 'cena')?.receta).toBe('gazpacho');
  }, LENTO);

  it('si todos comen fuera el sábado, ese día no tiene comidas', async () => {
    const huecos = semana().map((h) => (h.dia === 5 ? { ...h, comensales: [] } : h));
    const r = ok(await generarSemana(entrada({ huecos })));
    expect(r.comidas).toHaveLength(18);
    expect(r.comidas.some((c) => c.dia === 5 || c.sobrasDe?.dia === 5)).toBe(false);
  }, LENTO);

  it('hogar sin personas: semana vacía', async () => {
    const vacia = { ok: true, comidas: [], compra: [], euros: 0, costeIncompleto: false, avisos: [] };
    expect(await generarSemana(entrada({ personas: [], huecos: semana([]) }))).toEqual(vacia);
    expect(await generarSemana(entrada({ huecos: semana([]) }))).toEqual(vacia);
  });

  it('personas mal formadas: error explicado antes de generar nada', async () => {
    const error = async (extra: Partial<EntradaGenerador>) => {
      const r = await generarSemana(entrada(extra));
      if (r.ok || r.motivo !== 'error') throw new Error(JSON.stringify(r));
      return r.detalle;
    };
    expect(await error({ personas: [persona('ana', { dietas: ['keto' as never] }), persona('luis')] })).toBe("ana: dieta desconocida 'keto'");
    expect(await error({ personas: [persona('ana', { dietas: ['constructor' as never] }), persona('luis')] })).toBe("ana: dieta desconocida 'constructor'");
    expect(await error({ personas: [persona('ana', { alergias: ['polen' as never] }), persona('luis')] })).toBe("ana: alérgeno desconocido 'polen'");
    expect(await error({ personas: [persona('ana', { evitar: ['picante' as never] }), persona('luis')] })).toBe("ana: alérgeno desconocido 'picante'");
    expect(await error({ personas: [persona('ana', { edad: 0.5 }), persona('luis')] })).toBe('ana: la edad debe ser de 1 año o más');
    expect(await error({ personas: [persona('ana', { edad: Number.NaN }), persona('luis')] })).toBe('ana: la edad debe ser de 1 año o más');
    expect(await error({ personas: [persona('ana'), persona('luis'), persona('ana')] })).toBe("hay más de una persona con el id 'ana'");
    expect(await error({ huecos: [hueco(0, 'comida', ['ana', 'eva'])] })).toBe("lunes (comida): el comensal 'eva' no existe");
  });

  it('sin ninguna receta posible: semana vacía con aviso, no error', async () => {
    const r = ok(await generarSemana(entrada({ huecos: [hueco(0, 'desayuno', ['ana'], 1)] })));
    expect(r.comidas).toEqual([]);
    expect(r.avisos).toContain('No hay ninguna receta posible para el lunes (desayuno) con estos comensales y tiempo.');
  });

  it('con un presupuesto holgado el coste no pasa de él', async () => {
    const libre = ok(await generarSemana(entrada()));
    const presupuesto = Math.round(libre.euros * 1.05 * 100) / 100;
    const r = ok(await generarSemana(entrada({ presupuesto })));
    expect(r.euros).toBeLessThanOrEqual(presupuesto);
    expect(r.comidas).toHaveLength(21);
  }, 2 * LENTO);

  it('una tanda pone a los comensales de los dos huecos en la comida cocinada', async () => {
    const cat = { ...catalogo, recetas: catalogo.recetas.filter((r) => r.id === 'lentejas_verduras') };
    const r = ok(await generarSemana(entrada({
      cat, huecos: [hueco(0, 'comida', ['ana']), hueco(1, 'comida', ['luis'])],
    })));
    expect(r.comidas).toEqual([
      { dia: 0, franja: 'comida', receta: 'lentejas_verduras', comensales: [
        { persona: 'ana', variante: 'base', racion: 1 }, { persona: 'luis', variante: 'base', racion: 1 }] },
      { dia: 1, franja: 'comida', receta: 'lentejas_verduras', comensales: [{ persona: 'luis', variante: 'base', racion: 1 }],
        sobrasDe: { dia: 0, franja: 'comida' } },
    ]);
    const lentejas = cat.recetas[0]!.ingredientes.find((l) => l.ingrediente === 'lentejas')!.cantidadPorRacion;
    expect(r.compra.find((c) => c.ingrediente === 'lentejas')?.necesidad).toBe(2 * lentejas);
  });

  it('variantes, compra ordenada por sección y avisos en orden', async () => {
    const r = ok(await generarSemana(entrada({
      personas: [persona('cel', { dietas: ['sin_gluten'], racion: 0.7 }), persona('luis', { alergias: ['huevo'] })],
      cadenas: ['alcampo'],
      huecos: [
        hueco(0, 'comida', ['cel', 'luis'], 60, 'macarrones_tomate'),
        hueco(1, 'comida', ['luis'], 60, 'alubias_chorizo'),
        hueco(2, 'comida', ['luis'], 30, 'tortilla_patatas'), // luis es alérgico al huevo; 30 min deja fuera pollo_horno (vino sin precio)
        hueco(3, 'comida', ['cel'], 30, 'arroz_verduras'), // arroz de alcampo: precio antiguo
        hueco(4, 'cena', ['cel', 'luis'], 1), // ninguna receta cabe en 1 minuto
      ],
    })));
    expect(r.comidas[0]!.comensales).toEqual([
      { persona: 'cel', variante: 'sin_gluten', racion: 0.7 }, { persona: 'luis', variante: 'base', racion: 1 }]);
    expect(r.comidas.map((c) => c.dia)).toEqual([0, 1, 2, 3]);
    expect(r.avisos).toEqual([
      'Comprueba que los productos indiquen «sin gluten» y cuidado con la contaminación cruzada.',
      'Precios orientativos: revisa en tienda.',
      'Algunos precios tienen más de 21 días.',
      'Sin precio para Chorizo: no está incluido en el total.',
      'No hemos podido poner Tortilla de patatas el miércoles (comida): no encaja en ese hueco (comensales, tiempo o franja).',
      'No hay ninguna receta posible para el viernes (cena) con estos comensales y tiempo.',
    ]);
    expect(r.costeIncompleto).toBe(true);
    expect(r.compra.find((c) => c.ingrediente === 'chorizo')).toMatchObject({ sinPrecio: true, euros: null });
    const secciones = r.compra.map((c) => catalogo.ingredientes.find((i) => i.id === c.ingrediente)!.seccion);
    expect(secciones).toEqual([...secciones].sort((a, b) => a.localeCompare(b, 'es')));
  });
});
