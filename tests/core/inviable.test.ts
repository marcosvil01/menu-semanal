import { afterEach, describe, expect, it, vi } from 'vitest';
import { comprobarRecetasSuficientes, generarSemana, respaldoVoraz } from '../../src/core/generador';
import { construirModelo, recetasCandidatas, type EntradaGenerador } from '../../src/core/modelo';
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

const restrictiva = persona('vera', { dietas: ['vegana', 'sin_gluten'], alergias: ['frutos_cascara'] });

// Coeficiente de una columna en la función objetivo del LP.
const coef = (lp: string, col: string) => {
  const obj = lp.slice(0, lp.indexOf('Subject To'));
  const m = obj.match(new RegExp(`([+-]) ([\\d.]+) ${col}\\b`));
  return m ? Number(m[2]) * (m[1] === '-' ? -1 : 1) : 0;
};

afterEach(() => {
  vi.doUnmock('highs');
  vi.resetModules();
});

describe('comprobarRecetasSuficientes', () => {
  it('7 desayunos con solo 2 compatibles: faltan desayunos', () => {
    expect(comprobarRecetasSuficientes(entrada({ personas: [restrictiva], huecos: semana(['vera']) })))
      .toEqual({ franja: 'desayuno', disponibles: 2, necesarias: 7 });
  });

  it('2 desayunos compatibles bastan para 6 huecos (cada uno se repite hasta 3 veces)', () => {
    const huecos = semana(['vera']).filter((h) => h.franja === 'desayuno' && h.dia < 6);
    expect(comprobarRecetasSuficientes(entrada({ personas: [restrictiva], huecos }))).toBeNull();
  });

  it('una tanda cuenta como dos huecos', () => {
    const cat = { ...catalogo, recetas: catalogo.recetas.filter((r) => r.id === 'lentejas_verduras') };
    const dos = [hueco(0, 'comida', ['ana']), hueco(1, 'comida', ['ana'])];
    expect(comprobarRecetasSuficientes(entrada({ cat, huecos: dos }))).toBeNull();
    expect(comprobarRecetasSuficientes(entrada({ cat, huecos: [...dos, hueco(2, 'comida', ['ana'])] })))
      .toEqual({ franja: 'comida', disponibles: 1, necesarias: 3 });
  });

  it('comida y cena comparten recetas: se comprueban juntas', () => {
    // Sin leche, vegetariana y sin sal ni ajo, quedan pocas recetas de comida/cena para 3 cenas y 1 comida.
    const personas = [persona('p0', { edad: 1, alergias: ['leche'] }), persona('p1', { edad: 1, dietas: ['vegetariana'] }),
      persona('p2', { edad: 1, noMeGusta: ['sal', 'ajo'] })];
    const c = ['p0', 'p2', 'p1'];
    const huecos = [hueco(0, 'cena', c), hueco(1, 'cena', c), hueco(0, 'comida', c), hueco(2, 'cena', c), hueco(0, 'desayuno', [])];
    const r = comprobarRecetasSuficientes(entrada({ personas, huecos }));
    expect(r).toMatchObject({ franja: 'cena', necesarias: 4 });
    expect(r!.disponibles).toBeGreaterThan(0);
  });

  it('los huecos sin comensales o sin ninguna receta posible no cuentan', () => {
    expect(comprobarRecetasSuficientes(entrada({ huecos: [hueco(0, 'cena', []), hueco(1, 'cena', ['ana'], 1)] }))).toBeNull();
  });
});

describe('generarSemana: semanas imposibles', () => {
  it('pocas recetas: lo explica sin llamar al optimizador', async () => {
    expect(await generarSemana(entrada({ personas: [restrictiva], huecos: semana(['vera']) })))
      .toEqual({ ok: false, motivo: 'pocas_recetas', franja: 'desayuno', disponibles: 2, necesarias: 7 });
  });

  it('el hogar que antes daba «sin solución» ahora recibe una explicación', async () => {
    const personas = [persona('p0', { edad: 1, alergias: ['leche'] }), persona('p1', { edad: 1, dietas: ['vegetariana'] }),
      persona('p2', { edad: 1, noMeGusta: ['sal', 'ajo'] })];
    const c = ['p0', 'p2', 'p1'];
    const huecos = [hueco(0, 'cena', c), hueco(1, 'cena', c), hueco(0, 'comida', c), hueco(2, 'cena', c), hueco(0, 'desayuno', [])];
    expect(await generarSemana(entrada({ personas, huecos }), { limiteSegundos: 0.5 })).toMatchObject({ ok: false, motivo: 'pocas_recetas', franja: 'cena' });
  });

  it('presupuesto de 5 € para la semana: dice el mínimo', async () => {
    const r = await generarSemana(entrada({ presupuesto: 5 }));
    expect(r).toMatchObject({ ok: false, motivo: 'presupuesto' });
    if (r.ok || r.motivo !== 'presupuesto') throw new Error('inalcanzable');
    expect(r.minimo).toBeGreaterThan(5);
    expect(Math.round(r.minimo * 100)).toBeCloseTo(r.minimo * 100, 6); // céntimos exactos
  }, 20_000);

  it('si highs falla, usa el método simple y lo avisa', async () => {
    vi.doMock('highs', () => ({ default: () => Promise.resolve({ solve: () => { throw new Error('roto'); } }) }));
    const { generarSemana: generar } = await import('../../src/core/generador');
    const r = await generar(entrada());
    if (!r.ok) throw new Error(JSON.stringify(r));
    expect(r.comidas).toHaveLength(21);
    expect(r.avisos).toContain('Menú calculado con el método simple.');
  });

  it('highs se carga al primer uso, y si falla la carga se reintenta en la siguiente llamada', async () => {
    const real = (await vi.importActual<typeof import('highs')>('highs')).default;
    const carga = vi.fn(real).mockRejectedValueOnce(new Error('fallo pasajero'));
    vi.resetModules(); // que el núcleo se importe de nuevo, con el mock
    vi.doMock('highs', () => ({ default: carga }));
    const { generarSemana: generar } = await import('../../src/core/index');
    expect(carga).not.toHaveBeenCalled(); // importar el núcleo no carga el WASM
    const e = entrada({ huecos: [hueco(0, 'comida', ['ana'])] });
    const primera = await generar(e);
    expect(primera.ok && primera.avisos).toContain('Menú calculado con el método simple.');
    const segunda = await generar(e);
    expect(segunda.ok && segunda.avisos).not.toContain('Menú calculado con el método simple.');
    expect(carga).toHaveBeenCalledTimes(2);
  });

  it('un error de datos no se esconde tras el método simple', async () => {
    vi.doMock('highs', () => ({ default: () => Promise.resolve({ solve: () => { throw new Error('roto'); } }) }));
    const { generarSemana: generar } = await import('../../src/core/generador');
    const rota = { ...catalogo.recetas.find((r) => r.id === 'lentejas_verduras')!, id: 'rota' };
    rota.ingredientes = [...rota.ingredientes, { ingrediente: 'no_existe', cantidadPorRacion: 1, texto: '?' }];
    const cat = { ...catalogo, recetas: [...catalogo.recetas, rota] };
    await expect(generar(entrada({ cat }))).rejects.toThrow(/no_existe/);
  });
});

describe('generarSemana: huecos que se quedan vacíos se explican', () => {
  const LABORABLES = [0, 1, 2, 3, 4] as Hueco['dia'][];

  it('entre semana con 15 min y pocas recetas rápidas: ok, con huecos vacíos y aviso', async () => {
    // 10 comidas y cenas de 15 min y solo 6 recetas tan rápidas; el finde (90 min) tiene muchas más.
    const huecos = DIAS.flatMap((d) => (['comida', 'cena'] as Franja[]).map((f) => hueco(d, f, ['ana', 'luis'], LABORABLES.includes(d) ? 15 : 90)));
    const r = await generarSemana(entrada({ huecos }), { limiteSegundos: 1 });
    if (!r.ok) throw new Error(JSON.stringify(r));
    expect(r.comidas).toHaveLength(10);
    const vacios = r.avisos.filter((a) => /^No quedan recetas distintas para el (lunes|martes|miércoles|jueves|viernes) \((comida|cena)\)\.$/.test(a));
    expect(vacios).toHaveLength(4);
  }, 20_000);

  it('la misma receta fijada en dos comidas: se pone una vez y se avisa de la otra', async () => {
    const huecos = [hueco(0, 'comida', ['ana'], 90, 'gazpacho'), hueco(1, 'comida', ['ana'], 90, 'gazpacho')];
    const r = await generarSemana(entrada({ huecos }), { limiteSegundos: 0.5 });
    if (!r.ok) throw new Error(JSON.stringify(r));
    expect(r.comidas.map((c) => [c.dia, c.receta === 'gazpacho'])).toEqual([[0, true], [1, false]]);
    expect(r.avisos).toContain('No hemos podido poner Gazpacho el martes (comida): ya sale todas las veces posibles esta semana.');
  }, 20_000);
});

describe('una receta de desayuno y cena', () => {
  // El yogur, barato, sirve también de cena: puede repetirse en desayunos, pero no en cenas.
  const cat = { ...catalogo, recetas: catalogo.recetas.map((r) => (r.id === 'yogur_miel' ? { ...r, franjas: ['desayuno', 'cena'] as Franja[] } : r)) };
  // Casi gratis: sin el límite por franja, llenaría tres cenas.
  const usuario = ['yogur', 'miel'].map((ingrediente) => ({ cadena: 'aldi' as const, ingrediente, euros: 0.01, cantidad: 1000, fecha: '2026-12-04' }));
  const cenas = DIAS.map((d) => hueco(d, 'cena', ['ana']));
  const cenasDeYogur = (cs: { franja: Franja; receta: string }[]) => cs.filter((c) => c.franja === 'cena' && c.receta === 'yogur_miel').length;

  it('no sale en más de una cena (optimizador)', async () => {
    const r = await generarSemana(entrada({ cat, usuario, huecos: cenas }), { limiteSegundos: 1 });
    if (!r.ok) throw new Error(JSON.stringify(r));
    expect(cenasDeYogur(r.comidas)).toBe(1);
  }, 20_000);

  it('no sale en más de una cena (método simple)', () => {
    expect(cenasDeYogur(respaldoVoraz(entrada({ cat, usuario, huecos: cenas })))).toBe(1);
  });

  it('el modelo limita sus cenas a 1 y sus desayunos a 3', () => {
    const huecos = DIAS.flatMap((d) => (['desayuno', 'cena'] as Franja[]).map((f) => hueco(d, f, ['ana'])));
    const { lp, vars } = construirModelo(entrada({ cat, huecos }));
    const cols = (f: Franja) => Object.keys(vars).filter((c) => { const v = vars[c]!; return v.tipo === 'x' && v.receta === 'yogur_miel' && huecos[v.hueco]!.franja === f; });
    const filas = lp.replace(/\n {3}/g, ' ').split('\n'); // une las filas partidas en varias líneas
    const fila = (f: Franja) => filas.find((l) => l.startsWith(' usos') && cols(f).every((c) => l.includes(` ${c} `)));
    expect(fila('cena')).toMatch(/ <= 1$/);
    expect(fila('desayuno')).toMatch(/ <= 3$/);
  });
});

describe('respaldoVoraz', () => {
  it('cubre todos los huecos sin repetir comidas ni cenas y con desayunos ≤ 3', () => {
    const comidas = respaldoVoraz(entrada());
    expect(comidas).toHaveLength(21);
    expect(comidas.some((c) => c.sobrasDe)).toBe(false);
    const cocinadas = comidas.filter((c) => c.franja !== 'desayuno').map((c) => c.receta);
    expect(new Set(cocinadas).size).toBe(cocinadas.length);
    const usos = new Map<string, number>();
    for (const c of comidas.filter((x) => x.franja === 'desayuno')) usos.set(c.receta, (usos.get(c.receta) ?? 0) + 1);
    expect(Math.max(...usos.values())).toBeLessThanOrEqual(3);
  });

  it('solo usa candidatas, respeta las fijadas aptas y pone las variantes', () => {
    const e = entrada({
      personas: [persona('cel', { dietas: ['sin_gluten'], racion: 0.7 }), persona('luis', { alergias: ['huevo'] })],
      huecos: [hueco(0, 'comida', ['cel', 'luis'], 60, 'macarrones_tomate'), hueco(1, 'comida', ['luis'], 60, 'tortilla_patatas'),
        hueco(2, 'cena', ['cel', 'luis'], 1)],
    });
    const comidas = respaldoVoraz(e);
    const candidatas = recetasCandidatas(e);
    expect(comidas.map((c) => c.dia)).toEqual([0, 1]); // el hueco de 1 minuto se queda vacío
    for (const c of comidas) {
      const i = e.huecos.findIndex((h) => h.dia === c.dia && h.franja === c.franja);
      expect(candidatas[i]!.map((r) => r.id)).toContain(c.receta);
    }
    expect(comidas[0]).toMatchObject({ receta: 'macarrones_tomate', comensales: [
      { persona: 'cel', variante: 'sin_gluten', racion: 0.7 }, { persona: 'luis', variante: 'base', racion: 1 }] });
    expect(comidas[1]!.receta).not.toBe('tortilla_patatas'); // luis es alérgico al huevo
  });

  it('elige la candidata más barata por ración', () => {
    const cat = { ...catalogo, recetas: catalogo.recetas.filter((r) => ['alubias_chorizo', 'lentejas_verduras'].includes(r.id)) };
    // el chorizo no tiene precio y cuenta 3 € por ración: las lentejas salen más baratas
    expect(respaldoVoraz(entrada({ cat, huecos: [hueco(0, 'comida', ['ana'])] }))[0]!.receta).toBe('lentejas_verduras');
  });
});

describe('construirModelo: presupuesto blando y sin precio', () => {
  it('el presupuesto tiene holgura sp penalizada a 100 por euro', () => {
    const { lp } = construirModelo(entrada({ presupuesto: 40 }));
    expect(lp).toMatch(/presupuesto:[^<>=]*- 1 sp <= 40\n/);
    expect(coef(lp, 'sp')).toBe(100);
    expect(construirModelo(entrada()).lp).not.toMatch(/\bsp\b/);
  });

  it('un ingrediente sin precio penaliza con 3 cada receta que lo usa', () => {
    const e = entrada({ cadenas: ['alcampo'], huecos: [hueco(0, 'comida', ['ana'])] });
    const sin = construirModelo(e);
    const conPrecio = construirModelo({ ...e, usuario: [{ cadena: 'alcampo', ingrediente: 'chorizo', euros: 2, cantidad: 200, fecha: '2026-12-01' }] });
    const col = Object.keys(sin.vars).find((c) => { const v = sin.vars[c]!; return v.tipo === 'x' && v.receta === 'alubias_chorizo'; })!;
    expect(coef(sin.lp, col) - coef(conPrecio.lp, col)).toBeCloseTo(3, 6);
  });
});
