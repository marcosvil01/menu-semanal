import { describe, expect, it } from 'vitest';
import { elegirEnvases, totalCompra } from '../../src/core/envases';
import type { Oferta } from '../../src/core/precios';

const of = (cantidad: number, euros: number): Oferta =>
  ({ producto: `p-${cantidad}`, cadena: 'carrefour', cantidad, euros, fuente: 'lector', fecha: '2026-12-01', antiguo: false });
const resumen = (c: ReturnType<typeof elegirEnvases>) => c.envases.map((e) => [e.oferta.cantidad, e.unidades]);

describe('elegirEnvases', () => {
  it('1200 g con 500 g a 2 € y 1000 g a 3,5 €: 1000 + 500', () => {
    const c = elegirEnvases('lentejas', 1200, [of(500, 2), of(1000, 3.5)]);
    expect(resumen(c)).toEqual([[1000, 1], [500, 1]]);
    expect(c).toMatchObject({ euros: 5.5, sobrante: 300, sinPrecio: false });
  });

  it('necesidad exacta: un solo envase', () => {
    const c = elegirEnvases('lentejas', 1000, [of(500, 2), of(1000, 3.5)]);
    expect(resumen(c)).toEqual([[1000, 1]]);
    expect(c).toMatchObject({ euros: 3.5, sobrante: 0 });
  });

  it('a veces compensa comprar más de lo necesario', () => {
    // 900 g: 1000 g a 3,5 € gana a 2 × 500 g a 4 €
    expect(resumen(elegirEnvases('x', 900, [of(500, 2), of(1000, 3.5)]))).toEqual([[1000, 1]]);
  });

  it('con tres formatos encuentra el mínimo', () => {
    const c = elegirEnvases('x', 1300, [of(250, 1), of(500, 1.8), of(1000, 3.5)]);
    expect(c.euros).toBe(5.3); // 1000 + 250 + 250 = 3,5 + 2 = 5,5; 1000 + 500 = 5,3
    expect(c.sobrante).toBe(200);
  });

  it('con seis formatos (varias cadenas juntas) sigue siendo rápido y exacto', () => {
    const seis = [of(100, 0.45), of(200, 0.85), of(250, 1), of(500, 1.9), of(750, 2.9), of(1000, 3.7)];
    const t0 = process.cpuUsage(); // tiempo de CPU, no de reloj: con los núcleos ocupados por otra tarea el reloj contaría la espera
    const c = elegirEnvases('x', 9_870, seis);
    const grande = elegirEnvases('x', 40_000, seis); // sin poda tarda segundos
    const { user, system } = process.cpuUsage(t0);
    expect((user + system) / 1000).toBeLessThan(200);
    // 36,90 €: mínimo calculado aparte con programación dinámica sobre todas las cantidades de 9870 a 10870
    expect(c.euros).toBe(36.9);
    expect(grande.euros).toBe(148);
  });

  it('el ruido de coma flotante no compra un envase extra', () => {
    const c = elegirEnvases('x', 540.0000000000001, [of(540, 2)]);
    expect(resumen(c)).toEqual([[540, 1]]);
    expect(c.sobrante).toBe(0);
  });

  it('necesidad 0: nada que comprar', () => {
    expect(elegirEnvases('x', 0, [of(500, 2)])).toMatchObject({ envases: [], euros: 0, sobrante: 0, sinPrecio: false });
  });

  it('sin ofertas: sin precio', () => {
    expect(elegirEnvases('chorizo', 300, [])).toMatchObject({ envases: [], euros: null, sinPrecio: true });
  });
});

describe('totalCompra', () => {
  it('suma y marca el coste incompleto si algún ingrediente no tiene precio', () => {
    const a = elegirEnvases('a', 500, [of(500, 2)]);
    const b = elegirEnvases('b', 500, [of(500, 1.1)]);
    expect(totalCompra([a, b])).toEqual({ euros: 3.1, costeIncompleto: false });
    expect(totalCompra([a, elegirEnvases('chorizo', 100, [])])).toEqual({ euros: 2, costeIncompleto: true });
  });
});
