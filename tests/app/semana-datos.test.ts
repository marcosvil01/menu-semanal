import { describe, expect, it } from 'vitest';
import { fijadasParaFuera } from '../../src/app/datos/alternativas';
import { huecosDeAjustes } from '../../src/app/datos/entrada';
import { ESTADO_INICIAL, validarEstado, type Clave, type EstadoApp, type SemanaGuardada } from '../../src/app/datos/estado';
import { mover, porQue, puedeMover, racionesDe, totalOrientativo } from '../../src/app/datos/semana';
import type { ComidaPlan } from '../../src/core';
import { catalogo } from '../fixtures/catalogo';
import { precios } from '../fixtures/precios';

const HOY = '2026-12-06';
const com = (dia: number, franja: ComidaPlan['franja'], receta: string, sobrasDe?: ComidaPlan['sobrasDe']): ComidaPlan =>
  ({ dia, franja, receta, comensales: [{ persona: 'ana', variante: 'base', racion: 1 }], ...(sobrasDe ? { sobrasDe } : {}) });

const estado = (extra: Partial<EstadoApp> = {}): EstadoApp => ({
  ...structuredClone(ESTADO_INICIAL),
  personas: [{ id: 'ana', nombre: 'Ana', edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] }],
  ...extra,
});

const semanaCon = (comidas: ComidaPlan[], extra: Partial<SemanaGuardada> = {}): SemanaGuardada => ({
  creada: HOY, lunes: '2026-11-30', cadenas: ['aldi'], fijadas: {}, fuera: [], tachados: [], comprada: false,
  resultado: { ok: true, comidas, compra: [{ ingrediente: 'lentejas', necesidad: 400, envases: [], euros: 1.2, sobrante: 0, sinPrecio: false }], euros: 12.34, costeIncompleto: false, avisos: ['Un aviso'] },
  ...extra,
});

describe('porQue', () => {
  it('sin precios reales, el coste lleva la etiqueta «orientativo»', () => {
    const cat = { ...catalogo, ingredientes: catalogo.ingredientes.map((i) => ({ ...i, precioOrientativo: { euros: 1, cantidad: 1000, fecha: '2026-12-01' } })) };
    expect(porQue(com(2, 'comida', 'ensalada_mixta'), estado(), cat, HOY)[0]).toMatch(/^Cuesta \d+,\d{2} € \(orientativo\) por ración$/);
  });

  it('con precios completos, un ingrediente de temporada y otro en la despensa', () => {
    const e = estado({ preciosPersonales: precios, despensa: { garbanzos: 300, sal: 0 } });
    const frases = porQue(com(2, 'comida', 'garbanzos_espinacas'), e, catalogo, HOY);
    expect(frases).toHaveLength(3);
    expect(frases[0]).toMatch(/^Cuesta \d+,\d{2} € por ración$/);
    expect(frases[1]).toBe('De temporada: Espinacas'); // diciembre: las espinacas sí, el tomate no
    expect(frases[2]).toBe('Aprovecha de tu despensa: Garbanzos'); // sal con 0 no cuenta
  });

  it('«Aprovecha de tu despensa» usa la despensa con la que se generó la semana, no la actual', () => {
    const comida = com(2, 'comida', 'garbanzos_espinacas');
    const conSemana = (despensa: Record<string, number>, alGenerar?: Record<string, number>) =>
      estado({ despensa, semana: semanaCon([comida], alGenerar ? { despensaAlGenerar: alGenerar } : {}) });
    // Hoy ya no queda nada, pero al generar había garbanzos.
    expect(porQue(comida, conSemana({}, { garbanzos: 300 }), catalogo, HOY)).toContain('Aprovecha de tu despensa: Garbanzos');
    // Hoy hay garbanzos (comprados después), pero al generar no.
    expect(porQue(comida, conSemana({ garbanzos: 300 }, {}), catalogo, HOY).some((f) => f.startsWith('Aprovecha'))).toBe(false);
    // Una semana de antes, sin la despensa guardada: la actual, como hasta ahora.
    expect(porQue(comida, conSemana({ garbanzos: 300 }), catalogo, HOY)).toContain('Aprovecha de tu despensa: Garbanzos');
  });

  it('sin precios no dice cuánto cuesta (nunca con las penalizaciones del optimizador)', () => {
    const frases = porQue(com(2, 'comida', 'garbanzos_espinacas'), estado(), catalogo, HOY);
    expect(frases.some((f) => f.startsWith('Cuesta'))).toBe(false);
    expect(frases).toEqual(['De temporada: Espinacas']);
  });

  it('las sobras dicen de qué día son; sin nada que decir, no hay frases', () => {
    expect(porQue(com(6, 'comida', 'lentejas_verduras', { dia: 0, franja: 'comida' }), estado(), catalogo, HOY)).toEqual(['Sobras del lunes']);
    expect(porQue(com(1, 'comida', 'ensalada_atun'), estado(), catalogo, HOY)).toEqual([]);
    expect(porQue(com(1, 'comida', 'no_existe'), estado(), catalogo, HOY)).toEqual([]);
  });
});

describe('racionesDe', () => {
  it('suma las raciones de los comensales', () => {
    const c = { ...com(0, 'comida', 'gazpacho'), comensales: [{ persona: 'a', variante: 'base', racion: 1 }, { persona: 'b', variante: 'base', racion: 0.5 }] };
    expect(racionesDe(c)).toBe(1.5);
  });
});

describe('puedeMover', () => {
  const aj = structuredClone(ESTADO_INICIAL.ajustes); // comidas y cenas; 30 min entre semana, 60 el finde
  const semana = semanaCon([
    com(0, 'comida', 'lentejas_verduras'), com(6, 'comida', 'lentejas_verduras', { dia: 0, franja: 'comida' }), // tanda
    com(1, 'comida', 'merluza_horno'), com(3, 'comida', 'ensalada_mixta'), com(4, 'comida', 'gazpacho'), com(5, 'cena', 'pollo_horno'),
  ]);

  it('una comida de tanda no se mueve, ni como origen ni como destino', () => {
    const motivo = 'Las comidas de una tanda no se pueden mover.';
    expect(puedeMover(semana, catalogo, aj, '0-comida', '2-cena')).toEqual({ ok: false, motivo });
    expect(puedeMover(semana, catalogo, aj, '6-comida', '2-cena')).toEqual({ ok: false, motivo });
    expect(puedeMover(semana, catalogo, aj, '3-comida', '6-comida')).toEqual({ ok: false, motivo });
  });

  it('la receta tiene que admitir la franja de destino', () => {
    const conDesayuno = structuredClone(aj);
    conDesayuno.comidas.desayuno = Array(7).fill(true);
    expect(puedeMover(semana, catalogo, conDesayuno, '1-comida', '2-desayuno')).toEqual({ ok: false, motivo: 'Merluza al horno con patatas no es para desayuno.' });
  });

  it('su tiempo no puede pasar del máximo del día de destino (entre semana o fin de semana)', () => {
    // el pollo (55 min) cabe el sábado (60) pero no el jueves (30)
    expect(puedeMover(semana, catalogo, aj, '5-cena', '3-cena')).toEqual({ ok: false, motivo: 'Pollo al horno con patatas tarda 55 min y ese día tienes 30.' });
    // y el intercambio también cuenta: la merluza (35 min) iría al jueves, con 30
    expect(puedeMover(semana, catalogo, aj, '3-comida', '1-comida')).toEqual({ ok: false, motivo: 'Merluza al horno con patatas tarda 35 min y ese día tienes 30.' });
    expect(puedeMover(semana, catalogo, aj, '1-comida', '5-comida')).toEqual({ ok: true }); // 35 min un sábado: sí
  });

  it('el destino tiene que planificarse (y no estar fuera de casa)', () => {
    const sinCenaJueves = structuredClone(aj);
    sinCenaJueves.comidas.cena[3] = false;
    expect(puedeMover(semana, catalogo, sinCenaJueves, '3-comida', '3-cena')).toEqual({ ok: false, motivo: 'Ese hueco no se planifica.' });
    expect(puedeMover({ ...semana, fuera: ['2-cena'] }, catalogo, aj, '3-comida', '2-cena')).toEqual({ ok: false, motivo: 'Ese hueco está marcado como fuera de casa.' });
  });

  it('un caso válido: intercambio con otra comida y mover a un hueco vacío', () => {
    expect(puedeMover(semana, catalogo, aj, '3-comida', '4-comida')).toEqual({ ok: true });
    expect(puedeMover(semana, catalogo, aj, '3-comida', '2-cena')).toEqual({ ok: true });
  });

  it('sin comida de origen o al mismo hueco, no', () => {
    expect(puedeMover(semana, catalogo, aj, '2-cena', '3-cena').ok).toBe(false);
    expect(puedeMover(semana, catalogo, aj, '3-comida', '3-comida').ok).toBe(false);
  });
});

describe('mover', () => {
  const semana = semanaCon(
    [com(3, 'comida', 'ensalada_mixta'), com(4, 'comida', 'gazpacho')],
    { fijadas: { '3-comida': 'ensalada_mixta', '0-cena': 'otra' } },
  );

  it('intercambia las dos comidas y conserva compra, euros, avisos y comensales', () => {
    const r = mover(semana, '3-comida', '4-comida');
    expect(r.resultado.comidas.map((c) => [c.dia, c.franja, c.receta])).toEqual([[3, 'comida', 'gazpacho'], [4, 'comida', 'ensalada_mixta']]); // ordenadas por fecha, como las del núcleo
    expect(r.resultado.comidas.every((c) => c.comensales.length === 1 && c.comensales[0]!.persona === 'ana')).toBe(true);
    expect(r.resultado.compra).toBe(semana.resultado.compra);
    expect(r.resultado.euros).toBe(12.34);
    expect(r.resultado.avisos).toEqual(['Un aviso']);
    expect(semana.resultado.comidas[0]!.dia).toBe(3); // el original no se toca
  });

  it('a un hueco vacío: solo se mueve esa comida; las fijadas viajan con su comida', () => {
    const r = mover(semana, '3-comida', '2-cena');
    expect(r.resultado.comidas.map((c) => [c.dia, c.franja, c.receta])).toEqual([[2, 'cena', 'ensalada_mixta'], [4, 'comida', 'gazpacho']]);
    expect(r.fijadas).toEqual({ '2-cena': 'ensalada_mixta', '0-cena': 'otra' });
  });

  it('las comidas quedan ordenadas por día y franja aunque se mueva a antes de otras', () => {
    const s = semanaCon([com(1, 'comida', 'a'), com(1, 'cena', 'b'), com(2, 'comida', 'c')]);
    expect(mover(s, '2-comida', '1-desayuno').resultado.comidas.map((c) => [c.dia, c.franja, c.receta])).toEqual([[1, 'desayuno', 'c'], [1, 'comida', 'a'], [1, 'cena', 'b']]);
  });

  it('si solo la de destino estaba fijada, la fijada pasa al hueco de origen', () => {
    const r = mover({ ...semana, fijadas: { '4-comida': 'gazpacho' } }, '3-comida', '4-comida');
    expect(r.fijadas).toEqual({ '3-comida': 'gazpacho' });
  });
});

describe('fijadasParaFuera', () => {
  const comidas = [com(0, 'comida', 'a'), com(0, 'cena', 'b'), com(1, 'comida', 'c', { dia: 0, franja: 'comida' }), com(1, 'cena', 'd')];
  const semana = semanaCon(comidas);

  it('todas las sueltas menos la que pasa a fuera', () => {
    expect(fijadasParaFuera(semana, '1-cena')).toEqual({ '0-cena': 'b' });
    expect(fijadasParaFuera(semana, '0-cena')).toEqual({ '1-cena': 'd' });
  });

  it('si el hueco es de una tanda, la otra mitad queda libre (y las dos mitades no se fijan)', () => {
    expect(fijadasParaFuera(semana, '0-comida')).toEqual({ '0-cena': 'b', '1-cena': 'd' });
    expect(fijadasParaFuera(semana, '1-comida')).toEqual({ '0-cena': 'b', '1-cena': 'd' });
  });
});

describe('fuera en el estado y en los huecos', () => {
  const guardada = (fuera: unknown) => {
    const e = estado();
    e.semana = semanaCon([com(0, 'comida', 'gazpacho')]);
    return { ...e, semana: { ...e.semana, fuera } };
  };

  it('ausente, con claves que no existen o repetidas: vale [] y no hay error', () => {
    for (const fuera of [undefined, 'no', ['9-cena'], ['1-cena', '1-cena'], [3], null]) {
      const r = validarEstado(guardada(fuera), catalogo);
      expect(r.errores, JSON.stringify(fuera)).toEqual([]);
      expect(r.estado.semana?.fuera, JSON.stringify(fuera)).toEqual([]);
    }
  });

  it('claves válidas se conservan; si una comida cae en un hueco fuera, se descarta la semana', () => {
    expect(validarEstado(guardada(['1-cena', '2-comida']), catalogo).estado.semana?.fuera).toEqual(['1-cena', '2-comida']);
    const r = validarEstado(guardada(['0-comida']), catalogo);
    expect(r.estado.semana).toBeNull();
    expect(r.errores).toEqual(['Se ha descartado la semana guardada; puedes crearla de nuevo.']);
  });

  it('huecosDeAjustes se salta las claves de fuera', () => {
    const aj = ESTADO_INICIAL.ajustes;
    const todos = huecosDeAjustes(aj, [], {});
    const sin = huecosDeAjustes(aj, [], {}, ['2-cena' as Clave, '0-comida' as Clave]);
    expect(todos).toHaveLength(14);
    expect(sin.map((h) => `${h.dia}-${h.franja}`)).toEqual(todos.map((h) => `${h.dia}-${h.franja}`).filter((k) => k !== '2-cena' && k !== '0-comida'));
  });
});

describe('totalOrientativo', () => {
  const of = (fuente: 'usuario' | 'lector' | 'estimado' | 'orientativo') => ({ producto: 'p', cadena: 'aldi' as const, cantidad: 1000, euros: 1, fuente, fecha: HOY, antiguo: false });
  const conOfertas = (...fuentes: ('usuario' | 'lector' | 'estimado' | 'orientativo')[]) => {
    const s = semanaCon([]);
    s.resultado.compra = fuentes.map((f) => ({ ingrediente: 'lentejas', necesidad: 1, envases: [{ oferta: of(f), unidades: 1 }], euros: 1, sobrante: 0, sinPrecio: false }));
    return s;
  };

  it('es orientativo si alguna oferta es orientativa o estimada, o si no hay ninguna', () => {
    expect(totalOrientativo(conOfertas('usuario', 'orientativo'))).toBe(true);
    expect(totalOrientativo(conOfertas('lector', 'estimado'))).toBe(true);
    expect(totalOrientativo(conOfertas())).toBe(true);
    const sinPrecio = semanaCon([]);
    sinPrecio.resultado.compra = [{ ingrediente: 'pollo', necesidad: 1, envases: [], euros: null, sobrante: 0, sinPrecio: true }];
    expect(totalOrientativo(sinPrecio)).toBe(true);
  });

  it('con todas las ofertas de tus precios o del lector no lo es', () => {
    expect(totalOrientativo(conOfertas('usuario', 'lector'))).toBe(false);
  });
});

describe('porQue con el coste ya calculado', () => {
  it('usa el costeRacion que recibe en vez de recalcularlo', () => {
    const llamadas: string[] = [];
    const coste = (r: { id: string }) => { llamadas.push(r.id); return 2.5; };
    const frases = porQue(com(2, 'comida', 'garbanzos_espinacas'), estado({ preciosPersonales: precios }), catalogo, HOY, coste);
    expect(frases[0]).toBe('Cuesta 2,50 € por ración');
    expect(llamadas).toEqual(['garbanzos_espinacas']);
  });

  it('una comida de sobras no dice cuánto cuesta por ración ni calcula nada', () => {
    const llamadas: string[] = [];
    const coste = (r: { id: string }) => { llamadas.push(r.id); return 2.5; };
    const frases = porQue(com(6, 'comida', 'lentejas_verduras', { dia: 0, franja: 'comida' }), estado({ preciosPersonales: precios }), catalogo, HOY, coste);
    expect(frases.some((f) => f.startsWith('Cuesta'))).toBe(false);
    expect(frases).toContain('Sobras del lunes');
    expect(llamadas).toEqual([]);
  });
});
