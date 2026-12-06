import { afterEach, describe, expect, it, vi } from 'vitest';
import { atender, type Contestacion, type Pedido } from '../../src/app/motor/protocolo';
import { crearMotor, ErrorMotor } from '../../src/app/motor/motor';
import type { EntradaGenerador } from '../../src/core';
import type { Franja, Hueco, Persona } from '../../src/core/types';
import { catalogo } from '../fixtures/catalogo';
import { precios } from '../fixtures/precios';

const persona = (id: string): Persona => ({ id, nombre: id, edad: 30, racion: 1, alergias: [], evitar: [], dietas: [], noMeGusta: [] });
const huecos: Hueco[] = (['comida', 'cena'] as Franja[]).map((franja) => ({ dia: 0, franja, comensales: ['ana', 'luis'], tiempoMax: 90 }));
const entrada: EntradaGenerador = {
  cat: catalogo, personas: [persona('ana'), persona('luis')], huecos, cadenas: ['carrefour'], presupuesto: null,
  despensa: {}, caducaPronto: [], mes: 12, lector: precios, usuario: [], hoy: '2026-12-05',
};

describe('atender', () => {
  it('un pedido generar válido da ok con un resultado ok', async () => {
    const c = await atender({ id: 1, tipo: 'generar', entrada });
    expect(c.id).toBe(1);
    expect(c.ok && (c.valor as { ok: boolean }).ok).toBe(true);
  }, 30_000);

  it('una entrada rota no lanza: da ok false con un error en español', async () => {
    const rota = { ...entrada, cat: { ...catalogo, recetas: undefined } } as unknown as EntradaGenerador;
    const c = await atender({ id: 2, tipo: 'generar', entrada: rota });
    expect(c).toMatchObject({ id: 2, ok: false });
    expect(!c.ok && c.error).toMatch(/optimizador|menú|datos/i);
  });
});

// Worker falso: contesta con atender en el siguiente tick, salvo que se le pida callar.
class FalsoWorker {
  static creados: FalsoWorker[] = [];
  static callar = false;
  onmessage: ((e: { data: Contestacion }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onmessageerror: ((e: unknown) => void) | null = null;
  terminado = false;
  constructor() { FalsoWorker.creados.push(this); }
  postMessage(p: Pedido) {
    if (FalsoWorker.callar) return;
    void atender(p).then((c) => setTimeout(() => this.onmessage?.({ data: c })));
  }
  terminate() { this.terminado = true; }
}
const fabrica = () => new FalsoWorker() as unknown as Worker;

afterEach(() => { FalsoWorker.creados = []; FalsoWorker.callar = false; vi.useRealTimers(); });

describe('crearMotor', () => {
  it('dos pedidos simultáneos reciben cada uno su respuesta', async () => {
    const motor = crearMotor(fabrica);
    const otra = { ...entrada, huecos: huecos.slice(0, 1) };
    const [a, b] = await Promise.all([motor.generar(entrada), motor.generar(otra)]);
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) expect([a.comidas.length, b.comidas.length]).toEqual([2, 1]);
    expect(FalsoWorker.creados).toHaveLength(1);
    motor.cerrar();
  }, 30_000);

  it('un error del Worker rechaza los pendientes y el siguiente pedido usa un Worker nuevo', async () => {
    FalsoWorker.callar = true;
    const motor = crearMotor(fabrica);
    const p = motor.generar(entrada);
    const q = motor.generar(entrada);
    FalsoWorker.creados[0]!.onerror?.(new Event('error'));
    await expect(p).rejects.toThrow('No se ha podido preparar el optimizador.');
    await expect(q).rejects.toThrow('No se ha podido preparar el optimizador.');
    FalsoWorker.callar = false;
    expect((await motor.generar(entrada)).ok).toBe(true);
    expect(FalsoWorker.creados).toHaveLength(2);
    motor.cerrar();
  }, 30_000);

  it('messageerror también rechaza los pendientes', async () => {
    FalsoWorker.callar = true;
    const motor = crearMotor(fabrica);
    const p = motor.generar(entrada);
    FalsoWorker.creados[0]!.onmessageerror?.(new Event('messageerror'));
    await expect(p).rejects.toThrow('No se ha podido preparar el optimizador.');
    motor.cerrar();
  });

  it('un pedido sin respuesta se rechaza a los 30 s', async () => {
    vi.useFakeTimers();
    FalsoWorker.callar = true;
    const motor = crearMotor(fabrica);
    const p = motor.generar(entrada);
    const visto = expect(p).rejects.toThrow('El optimizador ha tardado demasiado.');
    const error = p.catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(30_000);
    await visto;
    expect(await error).toMatchObject({ tiempo: true });
    expect(await error).toBeInstanceOf(ErrorMotor);
    motor.cerrar();
  });

  it('comparar en hasta2 con 3 súpers tiene tope de 60 s (6 resoluciones), no de 30', async () => {
    vi.useFakeTimers();
    FalsoWorker.callar = true;
    const motor = crearMotor(fabrica);
    const { cadenas: _, ...sin } = entrada;
    let rechazado = false;
    const p = motor.comparar(sin, ['carrefour', 'aldi', 'alcampo'], 'hasta2');
    const visto = expect(p).rejects.toThrow('El optimizador ha tardado demasiado.').then(() => { rechazado = true; });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(rechazado).toBe(false);
    await vi.advanceTimersByTimeAsync(30_000);
    await visto;
    motor.cerrar();
  });

  it('tras el tope, los demás pendientes se rechazan igual y el siguiente pedido usa un Worker nuevo', async () => {
    vi.useFakeTimers();
    FalsoWorker.callar = true;
    const motor = crearMotor(fabrica);
    const p = motor.generar(entrada);
    await vi.advanceTimersByTimeAsync(10_000);
    const q = motor.generar(entrada);
    const vistos = [p, q].map((x) => expect(x).rejects.toThrow('El optimizador ha tardado demasiado.'));
    await vi.advanceTimersByTimeAsync(20_000);
    await Promise.all(vistos);
    expect(FalsoWorker.creados[0]!.terminado).toBe(true);
    FalsoWorker.callar = false;
    vi.useRealTimers();
    expect((await motor.generar(entrada)).ok).toBe(true);
    expect(FalsoWorker.creados).toHaveLength(2);
    motor.cerrar();
  }, 30_000);

  it('ignora eventos de un Worker que ya no es el actual', async () => {
    FalsoWorker.callar = true;
    const motor = crearMotor(fabrica);
    const p = motor.generar(entrada);
    const viejo = FalsoWorker.creados[0]!;
    viejo.onerror?.(new Event('error'));
    await expect(p).rejects.toThrow('No se ha podido preparar el optimizador.');
    FalsoWorker.callar = false;
    const q = motor.generar(entrada);
    viejo.onerror?.(new Event('error')); // tardío: no debe tumbar el Worker nuevo
    expect((await q).ok).toBe(true);
    motor.cerrar();
  }, 30_000);
});
