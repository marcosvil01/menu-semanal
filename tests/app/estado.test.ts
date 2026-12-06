import { describe, expect, it } from 'vitest';
import { ESTADO_INICIAL, exportarEstado, importarEstado, validarEstado, type EstadoApp, type SemanaGuardada } from '../../src/app/datos/estado';
import type { Persona } from '../../src/core';
import { catalogo } from '../fixtures/catalogo';

const ILEGIBLE = 'No se han podido leer tus datos guardados; empezamos de cero.';
const MSG_SEMANA = 'Se ha descartado la semana guardada; puedes crearla de nuevo.';
const persona = (id: string, extra: Partial<Persona> = {}): Persona =>
  ({ id, nombre: id, edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [], ...extra });

const semana = (receta = 'yogur_miel', persona = 'ana'): SemanaGuardada => ({
  creada: '2026-12-06', lunes: '2026-12-07', cadenas: ['aldi'],
  resultado: {
    ok: true, euros: 12.5, costeIncompleto: false, avisos: [], compra: [],
    comidas: [{ dia: 0, franja: 'desayuno', receta, comensales: [{ persona, variante: 'base', racion: 1 }] }],
  },
  fijadas: { '0-desayuno': receta }, fuera: [], tachados: [], comprada: false,
});

const estado = (extra: Partial<EstadoApp> = {}): EstadoApp => ({
  ...structuredClone(ESTADO_INICIAL), personas: [persona('ana')], semana: semana(), despensa: { lentejas: 500 },
  preciosUsuario: [{ cadena: 'aldi', ingrediente: 'lentejas', euros: 1.2, cantidad: 500, fecha: '2026-12-01' }],
  asistenteHecho: true, ...extra,
});

describe('estado guardado', () => {
  it('ida y vuelta exportar -> importar da el mismo estado, sin errores', () => {
    const e = estado();
    const texto = exportarEstado(e, '2026-12-06');
    expect(JSON.parse(texto)).toMatchObject({ formato: 'menu-semanal/datos', version: 1, exportado: '2026-12-06' });
    expect(texto).toContain('\n  "estado"');
    expect(importarEstado(texto, catalogo)).toEqual({ estado: e, errores: [], descartadas: [] });
  });

  it('el estado inicial es válido tal cual', () => {
    expect(validarEstado(ESTADO_INICIAL, catalogo)).toEqual({ estado: ESTADO_INICIAL, errores: [] });
  });

  it.each([null, 'x', 42, [], { version: 2 }])('basura %j -> estado inicial y mensaje', (basura) => {
    expect(validarEstado(basura, catalogo)).toEqual({ estado: ESTADO_INICIAL, errores: [ILEGIBLE] });
  });

  it('importar rechaza JSON roto y otros formatos sin lanzar', () => {
    expect(importarEstado('{', catalogo).estado).toBeNull();
    expect(importarEstado('{"formato":"otro","version":1,"estado":{}}', catalogo).estado).toBeNull();
    expect(importarEstado('{"formato":"menu-semanal/datos","version":2,"estado":{}}', catalogo).estado).toBeNull();
  });

  it('si se descartan todas las personas, el asistente vuelve a estar sin hacer', () => {
    const { estado: e, errores } = validarEstado({ ...estado(), semana: null, personas: [persona('a', { nombre: 'Cero', edad: 0 })] }, catalogo);
    expect(e.personas).toEqual([]);
    expect(e.asistenteHecho).toBe(false);
    expect(errores.length).toBeGreaterThan(0);
  });

  it('descarta personas malas, cada una con su error, y conserva la válida', () => {
    const { estado: e, errores } = validarEstado({
      ...estado(), semana: null,
      personas: [
        persona('ok'), persona('a', { nombre: 'Alérgica', alergias: ['marisco_raro' as never] }),
        persona('b', { nombre: 'Cero', edad: 0 }), persona('ok', { nombre: 'Repetida' }),
        { id: 'x', nombre: '  ', edad: 3, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] },
        persona('c', { nombre: 'Rara', dietas: ['constructor' as never] }), persona('d', { nombre: 'Gusto', noMeGusta: 'lentejas' as never }),
      ],
    }, catalogo);
    expect(e.personas.map((p) => p.id)).toEqual(['ok', 'd']); // lo que no le gusta mal escrito no descarta a la persona (se avisa)
    expect(errores).toHaveLength(6);
    expect(errores[0]).toMatch(/^Se ha descartado a Alérgica: .+\.$/);
    expect(errores[1]).toMatch(/^Se ha descartado a Cero: /);
    expect(errores[2]).toMatch(/^Se ha descartado a Repetida: /);
    expect(errores[3]).toMatch(/^Se ha descartado a una persona: /);
  });

  it.each([['lentejas'], [null], [{ 0: 'lentejas' }], [['lentejas', 3, null, 'lentejas ', 'no_existe']]])('noMeGusta %j que no es una lista de textos válida: se filtra con aviso y la persona se conserva', (malo) => {
    const { estado: e, errores } = validarEstado({ ...estado(), semana: null, personas: [persona('ana', { nombre: 'Ana', noMeGusta: malo as never })] }, catalogo);
    expect(e.personas.map((p) => p.id)).toEqual(['ana']);
    expect(Array.isArray(e.personas[0]!.noMeGusta)).toBe(true);
    expect(e.personas[0]!.noMeGusta.every((i) => i === 'lentejas')).toBe(true);
    expect(errores.length).toBeGreaterThan(0);
    expect(errores.some((x) => x.startsWith('Se ha descartado'))).toBe(false);
  });

  it('importarEstado dice qué personas se han descartado, con su motivo', () => {
    const texto = exportarEstado({ ...estado(), semana: null, personas: [persona('ok'), persona('b', { nombre: 'Cero', edad: 0 })] }, '2026-12-06');
    const r = importarEstado(texto, catalogo);
    expect(r.estado!.personas.map((p) => p.id)).toEqual(['ok']);
    expect(r.descartadas).toHaveLength(1);
    expect(r.descartadas[0]).toMatch(/^Se ha descartado a Cero: /);
    expect(importarEstado(exportarEstado(estado(), '2026-12-06'), catalogo).descartadas).toEqual([]);
  });

  it('un ingrediente desconocido en noMeGusta se quita con aviso y no descarta a la persona', () => {
    const { estado: e, errores } = validarEstado({
      ...estado(), semana: null,
      personas: [persona('ana', { nombre: 'Ana', noMeGusta: ['lentejas', 'no_existe', 'tampoco'] })],
    }, catalogo);
    expect(e.personas).toHaveLength(1);
    expect(e.personas[0]!.noMeGusta).toEqual(['lentejas']);
    expect(errores).toEqual(['Se han quitado de lo que no le gusta a Ana 2 ingredientes que ya no existen.']);
    expect(validarEstado({ ...estado(), semana: null, personas: [persona('ana', { nombre: 'Ana', noMeGusta: ['no_existe'] })] }, catalogo).errores)
      .toEqual(['Se ha quitado de lo que no le gusta a Ana 1 ingrediente que ya no existe.']);
  });

  it('ajustes: cada campo malo vuelve al inicial; presupuesto negativo avisa', () => {
    const { estado: e, errores } = validarEstado({
      ...estado(), semana: null,
      ajustes: { presupuesto: -5, cadenas: ['aldi', 'nope'], modoSupers: 'tres', comidas: { desayuno: [true], comida: Array(7).fill(false) },
        tiempoEntreSemana: 'mucho', tiempoFinde: 90, codigoPostal: '28001', tema: 'oscuro' },
    }, catalogo);
    expect(e.ajustes).toEqual({
      ...ESTADO_INICIAL.ajustes, comidas: { ...ESTADO_INICIAL.ajustes.comidas, comida: Array(7).fill(false) },
      tiempoFinde: 90, codigoPostal: '28001', tema: 'oscuro',
    });
    expect(errores).toHaveLength(1);
  });

  it('descarta la semana si una receta ya no existe en el catálogo', () => {
    const r = validarEstado(estado({ semana: semana('receta_borrada') }), catalogo);
    expect(r.estado.semana).toBeNull();
    expect(r.errores).toEqual([MSG_SEMANA]);
  });

  it('descarta la semana si una persona ya no existe o si falta algo', () => {
    expect(validarEstado(estado({ semana: semana('yogur_miel', 'fantasma') }), catalogo).estado.semana).toBeNull();
    const rota = { ...semana(), resultado: { ok: true, comidas: 'no' } };
    expect(validarEstado({ ...estado(), semana: rota }, catalogo).errores).toEqual([MSG_SEMANA]);
    expect(validarEstado({ ...estado(), semana: { ...semana(), fijadas: { '9-cena': 'yogur_miel' } } }, catalogo).estado.semana).toBeNull();
  });

  it('descarta la semana cuya comida viola la alergia de una persona actual', () => {
    const alergica = estado({ personas: [persona('ana', { alergias: ['leche'] })] }); // yogur_miel lleva leche
    const r = validarEstado(alergica, catalogo);
    expect(r.estado.semana).toBeNull();
    expect(r.errores).toEqual([MSG_SEMANA]);
    expect(validarEstado(estado(), catalogo).estado.semana).not.toBeNull();
  });

  it('despensa: quita ids desconocidos y cantidades negativas', () => {
    const { estado: e } = validarEstado({ ...estado(), despensa: { lentejas: 500, fantasma: 3, sal: -3, __proto__: 1, ajo: 'x', cebolla: 0 } }, catalogo);
    expect(e.despensa).toEqual({ lentejas: 500, cebolla: 0 });
  });

  it('precios: filtra los de usuario no válidos y pasa los personales por el lector del núcleo', () => {
    const producto = catalogo.productos[0]!.id;
    const { estado: e, errores } = validarEstado({
      ...estado(),
      preciosUsuario: [estado().preciosUsuario[0], { cadena: 'zara', ingrediente: 'lentejas', euros: 1, cantidad: 1, fecha: '2026-12-01' }, null],
      preciosPersonales: [{ producto, euros: 2, fecha: '2026-12-01' }, { producto: 'no_existe', euros: 2, fecha: '2026-12-01' }],
    }, catalogo);
    expect(e.preciosUsuario).toHaveLength(1);
    expect(e.preciosPersonales).toEqual([{ producto, euros: 2, fecha: '2026-12-01' }]);
    expect(errores).toHaveLength(2);
  });

  it('descarta la semana si una persona actual no figura como comensal (añadida después de generar)', () => {
    const r = validarEstado(estado({ personas: [persona('ana'), persona('luis')] }), catalogo);
    expect(r.estado.semana).toBeNull();
    expect(r.errores).toEqual([MSG_SEMANA]);
  });

  it('descarta la semana con lunes que no es lunes o no es fecha, creada mal formada o cadenas fuera de 1-2', () => {
    const malas: Partial<SemanaGuardada>[] = [
      { lunes: '2026-12-08' }, { lunes: '2026-02-30' }, { lunes: 'lunes' }, { creada: '2026-12-06T10:00:00Z' },
      { cadenas: [] }, { cadenas: ['aldi', 'dia', 'lidl'] }, { cadenas: ['aldi', 'aldi'] },
    ];
    for (const mala of malas) expect(validarEstado(estado({ semana: { ...semana(), ...mala } }), catalogo).estado.semana, JSON.stringify(mala)).toBeNull();
    expect(validarEstado(estado({ semana: { ...semana(), cadenas: ['aldi', 'dia'] } }), catalogo).estado.semana).not.toBeNull();
  });

  describe('despensaAlGenerar', () => {
    const lee = (despensaAlGenerar: unknown) => validarEstado(estado({ semana: { ...semana(), despensaAlGenerar } as SemanaGuardada }), catalogo);

    it('se conserva validada como la despensa: solo ingredientes del catálogo con cantidades de 0 o más', () => {
      const r = lee({ lentejas: 300, basico_raro: 5, garbanzos: -1, arroz: 'mucho', sal: 0 });
      expect(r.estado.semana!.despensaAlGenerar).toEqual({ lentejas: 300, sal: 0 });
      expect(r.errores).toEqual([]);
    });

    it('ausente o inválida se queda sin definir y sin error', () => {
      for (const mala of [undefined, null, 'no', 3, ['lentejas'], true]) {
        const r = lee(mala);
        expect(r.errores, JSON.stringify(mala)).toEqual([]);
        expect(r.estado.semana, JSON.stringify(mala)).not.toBeNull();
        expect(r.estado.semana!.despensaAlGenerar, JSON.stringify(mala)).toBeUndefined();
        expect(r.estado.semana, JSON.stringify(mala)).not.toHaveProperty('despensaAlGenerar');
      }
    });

    it('ida y vuelta por exportar e importar', () => {
      const e = estado({ semana: { ...semana(), despensaAlGenerar: { lentejas: 300 } } });
      expect(importarEstado(exportarEstado(e, '2026-12-06'), catalogo)).toEqual({ estado: e, errores: [], descartadas: [] });
    });
  });

  describe('resultado de la semana, campo a campo', () => {
    const oferta = { producto: catalogo.productos[0]!.id, cadena: 'aldi', cantidad: 500, euros: 1.2, fuente: 'lector', fecha: '2026-12-01', antiguo: false };
    const compra = { ingrediente: 'lentejas', necesidad: 300, envases: [{ oferta, unidades: 1 }], euros: 1.2, sobrante: 200, sinPrecio: false };
    const con = (c: unknown, extra: object = {}) => {
      const s = semana();
      return { ...s, resultado: { ...s.resultado, compra: [c], ...extra } };
    };
    const lee = (sem: unknown) => validarEstado({ ...estado(), semana: sem }, catalogo).estado.semana;

    it('acepta una compra completa y no conserva claves extra', () => {
      const sem = lee(con({ ...compra, extra: 1 }, { raro: true }));
      expect(sem).not.toBeNull();
      expect(sem!.resultado.compra[0]).toEqual(compra);
      expect(sem!.resultado).not.toHaveProperty('raro');
    });

    it.each([
      ['ingrediente desconocido', { ...compra, ingrediente: 'fantasma' }],
      ['necesidad negativa', { ...compra, necesidad: -1 }],
      ['sobrante no finito', { ...compra, sobrante: Infinity }],
      ['euros negativo', { ...compra, euros: -2 }],
      ['sinPrecio no booleano', { ...compra, sinPrecio: 'no' }],
      ['unidades negativas', { ...compra, envases: [{ oferta, unidades: -1 }] }],
      ['oferta con cadena mala', { ...compra, envases: [{ oferta: { ...oferta, cadena: 'zara' }, unidades: 1 }] }],
      ['oferta con fuente mala', { ...compra, envases: [{ oferta: { ...oferta, fuente: 'web' }, unidades: 1 }] }],
      ['oferta sin antiguo', { ...compra, envases: [{ oferta: { ...oferta, antiguo: undefined }, unidades: 1 }] }],
      ['oferta con euros negativos', { ...compra, envases: [{ oferta: { ...oferta, euros: -1 }, unidades: 1 }] }],
    ])('descarta la semana: %s', (_n, c) => { expect(lee(con(c))).toBeNull(); });

    it('descarta la semana con euros, costeIncompleto, avisos o sobrasDe mal', () => {
      expect(lee(con(compra, { euros: -1 }))).toBeNull();
      expect(lee(con(compra, { costeIncompleto: 1 }))).toBeNull();
      expect(lee(con(compra, { avisos: [3] }))).toBeNull();
      const s = semana();
      const comida = (sobrasDe: unknown) => ({ ...s, resultado: { ...s.resultado, comidas: [{ ...s.resultado.comidas[0], sobrasDe }] } });
      expect(lee(comida({ dia: 7, franja: 'cena' }))).toBeNull();
      expect(lee(comida({ dia: 0, franja: 'merienda' }))).toBeNull();
      expect(lee(comida({ dia: 0, franja: 'cena' }))).not.toBeNull();
    });
  });

  it('importar basura dentro de un archivo con formato válido da estado null, no el inicial', () => {
    const r = importarEstado('{"formato":"menu-semanal/datos","version":1,"estado":{"version":2}}', catalogo);
    expect(r).toEqual({ estado: null, errores: [ILEGIBLE], descartadas: [] });
  });

  it('no contamina prototipos con __proto__ / constructor en despensa y fijadas', () => {
    const base = JSON.stringify(exportarEstado(estado(), 'x') && JSON.parse(exportarEstado(estado(), 'x')));
    const sucio = base
      .replace('"despensa":{', '"despensa":{"__proto__":{"polluted":1},"constructor":5,')
      .replace('"fijadas":{', '"fijadas":{"__proto__":"yogur_miel","constructor":"yogur_miel",');
    expect(sucio).toContain('"__proto__"');
    const r = importarEstado(sucio, catalogo);
    expect(({} as any).polluted).toBeUndefined();
    expect(r.estado!.semana).toBeNull(); // clave de fijadas no válida: se descarta la semana
    expect(Object.keys(r.estado!.despensa)).toEqual(['lentejas']);
    expect(Object.getPrototypeOf(r.estado!.despensa)).toBe(Object.prototype);
    expect(({} as any).polluted).toBeUndefined();
  });

  it('ajustes.comidas: un array de 7 con un elemento no booleano vuelve al inicial de esa franja', () => {
    const cena = [true, true, true, 'no', true, true, true];
    const { estado: e } = validarEstado({ ...estado(), ajustes: { ...ESTADO_INICIAL.ajustes, comidas: { ...ESTADO_INICIAL.ajustes.comidas, cena, desayuno: Array(7).fill(true) } } }, catalogo);
    expect(e.ajustes.comidas.cena).toEqual(Array(7).fill(true));
    expect(e.ajustes.comidas.desayuno).toEqual(Array(7).fill(true));
    const comida = [false, true, true, 7, true, true, true];
    expect(validarEstado({ ...estado(), ajustes: { ...ESTADO_INICIAL.ajustes, comidas: { ...ESTADO_INICIAL.ajustes.comidas, comida } } }, catalogo).estado.ajustes.comidas.comida).toEqual(Array(7).fill(true));
  });
});
