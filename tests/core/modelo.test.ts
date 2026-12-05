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

  it('no hay tanda si un comensal del hueco de sobras es alérgico a la receta', () => {
    // tortilla_patatas (con huevo) como receta tanda solo para esta prueba
    const cat = { ...catalogo, recetas: catalogo.recetas.map((r) => (r.id === 'tortilla_patatas' ? { ...r, tanda: true } : r)) };
    const conAlergico = construirModelo(entrada({ cat, huecos: [hueco(0, 'comida', ['ana']), hueco(1, 'comida', ['luis'])] }));
    expect(ds(conAlergico.vars).some((d) => d.receta === 'tortilla_patatas')).toBe(false);
    expect(ds(construirModelo(entrada({ cat })).vars)).toContainEqual({ tipo: 'd', receta: 'tortilla_patatas', h1: 0, h2: 1 });
  });

  it('un básico solo entra en la compra si la despensa dice 0 explícitamente', () => {
    const compraSal = (despensa: Record<string, number>) => Object.values(construirModelo(entrada({ despensa })).vars)
      .some((v) => v.tipo === 'n' && v.oferta.producto.includes('-sal-'));
    expect(compraSal({})).toBe(false);
    expect(compraSal({ sal: 5 })).toBe(false);
    expect(compraSal({ sal: 0 })).toBe(true);
  });

  it('una receta de desayuno se puede usar 3 veces y su tanda cuenta 2', () => {
    const cat = { ...catalogo, recetas: catalogo.recetas.map((r) => (r.id === 'yogur_miel' ? { ...r, tanda: true } : r)) };
    const { lp, vars } = construirModelo(entrada({ cat, huecos: [hueco(0, 'desayuno', ['ana']), hueco(1, 'desayuno', ['ana'])] }));
    const d = Object.keys(vars).find((c) => vars[c]!.tipo === 'd' && (vars[c] as { receta: string }).receta === 'yogur_miel')!;
    const xsYogur = Object.keys(vars).filter((c) => vars[c]!.tipo === 'x' && (vars[c] as { receta: string }).receta === 'yogur_miel');
    const fila = lp.split('\n').find((l) => l.startsWith(' usos') && l.includes(` ${d} `))!;
    expect(fila).toMatch(new RegExp(`: \\+ 1 ${xsYogur[0]} \\+ 1 ${xsYogur[1]} \\+ 2 ${d} <= 3$`));
  });

  it('los límites de frecuencia escalan con las comidas y cenas de la semana', () => {
    const comidas = ([0, 1, 2, 3, 4, 5, 6] as Hueco['dia'][]).map((d) => hueco(d, 'comida', ['ana']));
    const { lp } = construirModelo(entrada({ huecos: comidas })); // k = 7/14
    expect(lp).toMatch(/min_legumbre:[^<>=]*>= 1\n/);
    expect(lp).toMatch(/max_legumbre:[^<>=]*<= 2\n/);
    expect(lp).toMatch(/min_pescado:[^<>=]*>= 1\n/);
    expect(lp).toMatch(/max_pescado:[^<>=]*<= 2\n/);
    expect(construirModelo(entrada({ huecos: [hueco(0, 'desayuno', ['ana'])] })).lp).not.toMatch(/(min|max)_/);
  });

  it('la fila de presupuesto solo aparece con presupuesto', () => {
    expect(construirModelo(entrada()).lp).not.toContain('presupuesto:');
    expect(construirModelo(entrada({ presupuesto: 40 })).lp).toMatch(/presupuesto:[^<>=]*<= 40\n/);
  });

  it('las secciones Binary y Generals sin columnas se omiten', () => {
    const conTodo = construirModelo(entrada()).lp;
    expect(conTodo).toMatch(/\nBinary\n x0 /);
    expect(conTodo).toMatch(/\nGenerals\n n0 /);
    expect(construirModelo(entrada({ cadenas: [] })).lp).not.toContain('Generals');
    const sinRecetas = construirModelo(entrada({ huecos: [hueco(0, 'comida', ['ana'], 1)], cadenas: [] })).lp;
    expect(sinRecetas).not.toMatch(/Binary|Generals/);
    expect(sinRecetas).toMatch(/\nEnd\n$/);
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
