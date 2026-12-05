import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Producto } from '../../src/core/types';
import { leerPrecios, type Respuesta } from '../../scripts/precios/lector';

const ficha = (n: string) => readFileSync(`tests/fixtures/paginas/${n}.html`, 'utf8');
const ALDI = 'https://www.aldi.es/producto/';
const CARR = 'https://www.carrefour.es/supermercado/';
const prod = (id: string, cadena: Producto['cadena'], url?: string): Producto => ({
  id, cadena, ingrediente: 'garbanzo', nombre: id, url, cantidad: 500,
});
const ok = (texto: string, urlFinal: string): Respuesta => ({ status: 200, texto, urlFinal });

// Red falsa: respuestas por URL (o función que lanza); registra URLs y pausas.
function montar(respuestas: Record<string, Respuesta | 'error'>) {
  const urls: string[] = [];
  const pausas: number[] = [];
  return {
    urls,
    pausas,
    op: {
      hoy: '2026-12-05',
      pedir: async (u: string) => {
        urls.push(u);
        const r = respuestas[u] ?? { status: 404, texto: '', urlFinal: u };
        if (r === 'error') throw new Error('red');
        return r;
      },
      esperar: async (ms: number) => void pausas.push(ms),
    },
  };
}
const robots = (host: string, texto = '') => ({
  [`https://${host}/robots.txt`]: { status: 200, texto, urlFinal: '' } as Respuesta,
});

describe('leerPrecios', () => {
  const a1 = prod('a1', 'aldi', `${ALDI}a1`);
  const c1 = prod('c1', 'carrefour', `${CARR}c1`);

  it('lee aldi y carrefour', async () => {
    const r = montar({
      ...robots('www.aldi.es'), ...robots('www.carrefour.es'),
      [a1.url!]: ok(ficha('aldi'), a1.url!), [c1.url!]: ok(ficha('carrefour'), c1.url!),
    });
    const inf = await leerPrecios([c1, a1], r.op);
    expect(inf.precios).toEqual([
      { producto: 'a1', euros: 1.11, fecha: '2026-12-05' },
      { producto: 'c1', euros: 2.22, fecha: '2026-12-05' },
    ]);
    expect(inf.leidos).toBe(2);
    expect(r.urls).toEqual([
      'https://www.aldi.es/robots.txt', a1.url, 'https://www.carrefour.es/robots.txt', c1.url,
    ]);
  });

  it('pausa de 3000 ms entre peticiones', async () => {
    const r = montar({
      ...robots('www.aldi.es'), ...robots('www.carrefour.es'),
      [a1.url!]: ok(ficha('aldi'), a1.url!), [c1.url!]: ok(ficha('carrefour'), c1.url!),
    });
    await leerPrecios([a1, c1], r.op);
    expect(r.pausas).toEqual([3000, 3000, 3000]);
  });

  it('respeta robots', async () => {
    const r = montar({ ...robots('www.aldi.es', 'User-agent: *\nDisallow: /producto/'), [a1.url!]: ok(ficha('aldi'), a1.url!) });
    const inf = await leerPrecios([a1], r.op);
    expect(inf.fallos).toEqual([{ producto: 'a1', motivo: 'robots.txt no lo permite' }]);
    expect(r.urls).toEqual(['https://www.aldi.es/robots.txt']);
  });

  it('robots 404 permite; robots 403 bloquea la cadena', async () => {
    const pagina = { [a1.url!]: ok(ficha('aldi'), a1.url!) };
    const r1 = montar(pagina); // robots sin definir -> 404
    expect((await leerPrecios([a1], r1.op)).leidos).toBe(1);

    const a2 = prod('a2', 'aldi', `${ALDI}a2`);
    const r2 = montar({ 'https://www.aldi.es/robots.txt': { status: 403, texto: '', urlFinal: '' }, ...pagina });
    const inf = await leerPrecios([a1, a2], r2.op);
    expect(inf.bloqueadas).toEqual(['aldi']);
    expect(inf.fallos).toEqual([
      { producto: 'a1', motivo: 'robots.txt no disponible' },
      { producto: 'a2', motivo: 'robots.txt no disponible' },
    ]);
    expect(r2.urls).toEqual(['https://www.aldi.es/robots.txt']);
  });

  it('403 a mitad detiene solo esa cadena', async () => {
    const a2 = prod('a2', 'aldi', `${ALDI}a2`);
    const a3 = prod('a3', 'aldi', `${ALDI}a3`);
    const previo = { producto: 'a3', euros: 5, fecha: '2026-11-01' };
    const r = montar({
      ...robots('www.aldi.es'), ...robots('www.carrefour.es'),
      [a1.url!]: ok(ficha('aldi'), a1.url!),
      [a2.url!]: { status: 403, texto: '', urlFinal: a2.url! },
      [c1.url!]: ok(ficha('carrefour'), c1.url!),
    });
    const inf = await leerPrecios([a1, a2, a3, c1], { ...r.op, anteriores: [previo] });
    expect(r.urls).not.toContain(a3.url);
    expect(r.urls).toContain(c1.url);
    expect(inf.bloqueadas).toEqual(['aldi']);
    expect(inf.fallos).toEqual([
      { producto: 'a2', motivo: 'aldi ha bloqueado el acceso' },
      { producto: 'a3', motivo: 'aldi ha bloqueado el acceso' },
    ]);
    expect(inf.precios).toContainEqual(previo);
    expect(inf.leidos).toBe(2);
  });

  it('ignora otras cadenas y rechaza hosts ajenos', async () => {
    const r = montar({});
    const inf = await leerPrecios(
      [
        prod('x', 'alcampo', 'https://www.alcampo.es/x'),
        prod('e', 'aldi', 'https://evil.example/x'),
        prod('h', 'aldi', 'http://www.aldi.es/producto/h'),
        prod('s', 'aldi'),
      ],
      r.op,
    );
    expect(inf.fallos.map((f) => f.producto)).toEqual(['e', 'h', 's']);
    expect(inf.fallos.every((f) => f.motivo === 'URL no válida para aldi')).toBe(true);
    expect(r.urls).toEqual([]);
  });

  it('redirección HTTP (3xx) → fallo', async () => {
    const r = montar({ ...robots('www.aldi.es'), [a1.url!]: { status: 301, texto: '', urlFinal: a1.url! } });
    const inf = await leerPrecios([a1], r.op);
    expect(inf.fallos).toEqual([{ producto: 'a1', motivo: 'la ficha redirige a otra página' }]);
    expect(inf.bloqueadas).toEqual([]);
  });

  it('salto sospechoso conserva el anterior', async () => {
    const html = (p: string) => `<script type="application/ld+json">{"@type":"Product","offers":{"@type":"Offer","price":${p},"priceCurrency":"EUR"}}</script>`;
    const previo = { producto: 'a1', euros: 1, fecha: '2026-11-01' };
    const r = montar({ ...robots('www.aldi.es'), [a1.url!]: ok(html('3.5'), a1.url!) });
    const inf = await leerPrecios([a1], { ...r.op, anteriores: [previo] });
    expect(inf.fallos).toEqual([{ producto: 'a1', motivo: 'salto de precio sospechoso (1 € → 3.5 €)' }]);
    expect(inf.precios).toEqual([previo]);

    const r2 = montar({ ...robots('www.aldi.es'), [a1.url!]: ok(html('2.9'), a1.url!) });
    const inf2 = await leerPrecios([a1], { ...r2.op, anteriores: [previo] });
    expect(inf2.fallos).toEqual([]);
    expect(inf2.precios).toEqual([{ producto: 'a1', euros: 2.9, fecha: '2026-12-05' }]);
  });

  it('error de red → sin respuesta; 404 → ya no existe; sin precio → no trae precio', async () => {
    const a2 = prod('a2', 'aldi', `${ALDI}a2`);
    const a3 = prod('a3', 'aldi', `${ALDI}a3`);
    const a4 = prod('a4', 'aldi', `${ALDI}a4`);
    const r = montar({
      ...robots('www.aldi.es'),
      [a1.url!]: 'error',
      [a2.url!]: { status: 404, texto: '', urlFinal: a2.url! },
      [a3.url!]: ok('<html></html>', a3.url!),
      [a4.url!]: { status: 418, texto: '', urlFinal: a4.url! },
    });
    const inf = await leerPrecios([a1, a2, a3, a4], r.op);
    expect(inf.fallos).toEqual([
      { producto: 'a1', motivo: 'sin respuesta' },
      { producto: 'a2', motivo: 'la ficha ya no existe' },
      { producto: 'a3', motivo: 'la ficha no trae precio' },
      { producto: 'a4', motivo: 'HTTP 418' },
    ]);
  });

  it.each([401, 451, 500, 502])('HTTP %i bloquea la cadena', async (status) => {
    const a2 = prod('a2', 'aldi', `${ALDI}a2`);
    const r = montar({ ...robots('www.aldi.es'), [a1.url!]: { status, texto: '', urlFinal: a1.url! } });
    const inf = await leerPrecios([a1, a2], r.op);
    expect(inf.bloqueadas).toEqual(['aldi']);
    expect(r.urls).not.toContain(a2.url);
  });

  it('precio de 1000 € o más → no trae precio', async () => {
    const html = (p: string) => `<script type="application/ld+json">{"@type":"Product","offers":{"@type":"Offer","price":${p},"priceCurrency":"EUR"}}</script>`;
    const r = montar({ ...robots('www.aldi.es'), [a1.url!]: ok(html('1000'), a1.url!) });
    const inf = await leerPrecios([a1], r.op);
    expect(inf.fallos).toEqual([{ producto: 'a1', motivo: 'la ficha no trae precio' }]);
    expect(inf.leidos).toBe(0);
  });
});
