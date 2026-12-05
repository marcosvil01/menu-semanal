import loadHighs from 'highs';
import { describe, expect, it } from 'vitest';
import { construirModelo, type EntradaGenerador, type MapaVars } from '../../src/core/modelo';
import type { Franja, Hueco, Persona } from '../../src/core/types';
import { catalogo } from '../fixtures/catalogo';
import { precios } from '../fixtures/precios';

const persona = (id: string, extra: Partial<Persona> = {}): Persona => ({
  id, nombre: id, edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [], ...extra,
});
const hueco = (dia: Hueco['dia'], franja: Franja, comensales: string[], tiempoMax = 60, fijada?: string): Hueco =>
  ({ dia, franja, comensales, tiempoMax, ...(fijada ? { fijada } : {}) });

const entrada = (extra: Partial<EntradaGenerador> = {}): EntradaGenerador => ({
  cat: catalogo, personas: [persona('ana'), persona('luis', { alergias: ['huevo'] })],
  huecos: [hueco(0, 'comida', ['ana']), hueco(1, 'comida', ['ana'])],
  cadenas: ['carrefour', 'aldi'], presupuesto: null, despensa: {}, caducaPronto: [], mes: 12,
  lector: precios, usuario: [], hoy: '2026-12-05', ...extra,
});

// Semana completa: 7 días × 3 franjas, dos personas.
const semana = (): Hueco[] => ([0, 1, 2, 3, 4, 5, 6] as Hueco['dia'][]).flatMap((d) =>
  (['desayuno', 'comida', 'cena'] as Franja[]).map((f) => hueco(d, f, ['ana', 'luis'], 90)));

const xs = (vars: MapaVars) => Object.values(vars).flatMap((v) => (v.tipo === 'x' ? [v] : []));
const ds = (vars: MapaVars) => Object.values(vars).flatMap((v) => (v.tipo === 'd' ? [v] : []));

async function resolver(lp: string) {
  const highs = await loadHighs();
  const r = highs.solve(lp, { output_flag: false });
  if (r.Status !== 'Optimal') throw new Error(`estado inesperado: ${r.Status}`);
  return r.Columns;
}

describe('construirModelo', () => {
  it('un hueco sin comensales no genera variables', () => {
    const { vars } = construirModelo(entrada({ huecos: [hueco(0, 'comida', []), hueco(1, 'comida', ['ana'])] }));
    expect(xs(vars).some((v) => v.hueco === 0)).toBe(false);
    expect(xs(vars).some((v) => v.hueco === 1)).toBe(true);
  });

  it('una receta de 45 min no es candidata en un hueco de 30 min', () => {
    const { vars } = construirModelo(entrada({ huecos: [hueco(0, 'comida', ['ana'], 30), hueco(1, 'comida', ['ana'], 60)] }));
    const lentejas = xs(vars).filter((v) => v.receta === 'lentejas_verduras').map((v) => v.hueco);
    expect(lentejas).toEqual([1]);
  });

  it('una receta con huevo no es candidata si un comensal es alérgico', () => {
    const { vars } = construirModelo(entrada({ huecos: [hueco(0, 'comida', ['ana', 'luis']), hueco(1, 'comida', ['ana'])] }));
    const tortilla = xs(vars).filter((v) => v.receta === 'tortilla_patatas').map((v) => v.hueco);
    expect(tortilla).toEqual([1]);
  });

  it('existe una tanda de lunes a martes para una receta tanda, y no para las demás', () => {
    const { vars } = construirModelo(entrada());
    expect(ds(vars)).toContainEqual({ tipo: 'd', receta: 'lentejas_verduras', h1: 0, h2: 1 });
    const tanda = new Set(catalogo.recetas.filter((r) => r.tanda).map((r) => r.id));
    expect(ds(vars).every((d) => tanda.has(d.receta) && d.h1 === 0 && d.h2 === 1)).toBe(true);
  });

  it('la fila de presupuesto solo aparece con presupuesto', () => {
    expect(construirModelo(entrada()).lp).not.toContain('presupuesto:');
    expect(construirModelo(entrada({ presupuesto: 40 })).lp).toMatch(/presupuesto:[^<>=]*<= 40\n/);
  });

  it('fijada fuerza la receta si es candidata y nunca una no apta', async () => {
    const huecos = [hueco(0, 'comida', ['ana'], 60, 'tortilla_patatas'), hueco(1, 'comida', ['luis'], 60, 'tortilla_patatas')];
    const { lp, vars } = construirModelo(entrada({ huecos }));
    expect(xs(vars).some((v) => v.receta === 'tortilla_patatas' && v.hueco === 1)).toBe(false);
    const cols = await resolver(lp);
    const elegidas = Object.entries(vars).filter(([c, v]) => v.tipo === 'x' && cols[c]!.Primal > 0.5).map(([, v]) => v);
    expect(elegidas).toContainEqual({ tipo: 'x', receta: 'tortilla_patatas', hueco: 0 });
  });

  it('la compra cubre cada variante y ración, descuenta despensa y no compra básicos', async () => {
    const e = entrada({
      personas: [persona('cel', { dietas: ['sin_gluten'] }), persona('nino', { racion: 0.5 })],
      huecos: [hueco(0, 'comida', ['cel', 'nino'], 60, 'macarrones_tomate')],
      cadenas: ['carrefour'], despensa: { tomate: 1000 },
    });
    const { lp, vars } = construirModelo(e);
    const cols = await resolver(lp);
    const comprado: Record<string, number> = {};
    for (const [c, v] of Object.entries(vars)) {
      if (v.tipo !== 'n') continue;
      // 'orientativo:<ing>' no es un producto del catálogo
      const ing = catalogo.productos.find((p) => p.id === v.oferta.producto)?.ingrediente ?? v.oferta.producto.split(':')[1]!;
      comprado[ing] = (comprado[ing] ?? 0) + v.oferta.cantidad * Math.round(cols[c]!.Primal);
    }
    expect(comprado.pasta_sin_gluten).toBeGreaterThanOrEqual(90);
    expect(comprado.pasta).toBeGreaterThanOrEqual(45);
    expect(comprado.cebolla).toBeGreaterThanOrEqual(45);
    expect(comprado.tomate ?? 0).toBe(0);
    expect(comprado.aceite_oliva ?? 0).toBe(0);
  });

  it('una semana completa del fixture parsea y se resuelve con highs', async () => {
    const { lp, vars } = construirModelo(entrada({ huecos: semana(), presupuesto: 200, caducaPronto: ['espinacas'] }));
    expect(lp).not.toMatch(/\de[-+]?\d/); // sin notación exponencial
    const cols = await resolver(lp);
    // cada hueco queda cubierto exactamente una vez (por x o por una tanda)
    const cubre = new Array(21).fill(0);
    for (const [c, v] of Object.entries(vars)) {
      if (cols[c]!.Primal < 0.5) continue;
      if (v.tipo === 'x') cubre[v.hueco]++;
      if (v.tipo === 'd') { cubre[v.h1]++; cubre[v.h2]++; }
    }
    expect(cubre).toEqual(new Array(21).fill(1));
  }, 30_000); // los envases enteros hacen lenta la resolución (~3 s): el límite de tiempo es cosa del generador
});
