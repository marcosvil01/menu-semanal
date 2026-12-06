import { describe, expect, it } from 'vitest';
import { ESTADO_INICIAL, exportarEstado, importarEstado, validarEstado, type EstadoApp, type SemanaGuardada } from '../../src/app/datos/estado';
import type { Persona } from '../../src/core';
import { catalogo } from '../fixtures/catalogo';

const ILEGIBLE = 'No se han podido leer tus datos guardados; empezamos de cero.';
const MSG_SEMANA = 'Se ha descartado la semana guardada; puedes crearla de nuevo.';
const persona = (id: string, extra: Partial<Persona> = {}): Persona =>
  ({ id, nombre: id, edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [], ...extra });

const semana = (receta = 'yogur_miel', persona = 'ana'): SemanaGuardada => ({
  creada: '2026-12-06T10:00:00.000Z', lunes: '2026-12-07', cadenas: ['aldi'],
  resultado: {
    ok: true, euros: 12.5, costeIncompleto: false, avisos: [], compra: [],
    comidas: [{ dia: 0, franja: 'desayuno', receta, comensales: [{ persona, variante: 'base', racion: 1 }] }],
  },
  fijadas: { '0-desayuno': receta }, tachados: [], comprada: false,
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
    expect(importarEstado(texto, catalogo)).toEqual({ estado: e, errores: [] });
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

  it('descarta personas malas, cada una con su error, y conserva la válida', () => {
    const { estado: e, errores } = validarEstado({
      ...estado(), semana: null,
      personas: [
        persona('ok'), persona('a', { nombre: 'Alérgica', alergias: ['marisco_raro' as never] }),
        persona('b', { nombre: 'Cero', edad: 0 }), persona('ok', { nombre: 'Repetida' }),
        { id: 'x', nombre: '  ', edad: 3, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] },
        persona('c', { nombre: 'Rara', dietas: ['constructor' as never] }), persona('d', { nombre: 'Gusto', noMeGusta: ['no_existe'] }),
      ],
    }, catalogo);
    expect(e.personas.map((p) => p.id)).toEqual(['ok']);
    expect(errores).toHaveLength(6);
    expect(errores[0]).toMatch(/^Se ha descartado a Alérgica: .+\.$/);
    expect(errores[1]).toMatch(/^Se ha descartado a Cero: /);
    expect(errores[2]).toMatch(/^Se ha descartado a Repetida: /);
    expect(errores[3]).toMatch(/^Se ha descartado a una persona: /);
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
});
