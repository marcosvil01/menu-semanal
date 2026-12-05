import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Ingrediente } from '../../src/core/types';
import zlib from 'node:zlib';
import { SITEMAPS, descomprimir, extraerLocs, proponerCandidatos, soloProductosDe } from '../../scripts/precios/candidatos';

const leer = (f: string) => fs.readFileSync(path.join(__dirname, '../fixtures/sitemaps', f), 'utf8');
const ing = (id: string, nombre: string) => ({ id, nombre }) as Ingrediente;
const A = 'https://www.aldi.es/producto/';

describe('extraerLocs', () => {
  it('índice y urls', () => {
    const indice = extraerLocs(leer('indice.xml'));
    expect(indice.tipo).toBe('indice');
    expect(indice.locs).toHaveLength(2);
    const urls = extraerLocs(leer('productos.xml'));
    expect(urls.tipo).toBe('urls');
    expect(urls.locs).toHaveLength(5);
    expect(urls.locs).toContain(`${A}galletas-chocolate-y-avena-555.html?a=1&b=2`);
  });
});

describe('proponerCandidatos', () => {
  it('propone por tokens y sin tildes', () => {
    const urls = [`${A}lentejas-pardinas-cocidas-bote-456.html`, `${A}lentejas-pardinas-123.html`, `${A}garbanzos-789.html`, `${A}platano-canarias-1.html`];
    const r = proponerCandidatos(urls, [ing('lentejas', 'Lentejas pardinas'), ing('platano', 'Plátano de Canarias')]);
    expect(r.lentejas).toEqual([`${A}lentejas-pardinas-123.html`, `${A}lentejas-pardinas-cocidas-bote-456.html`]);
    expect(r.platano).toEqual([`${A}platano-canarias-1.html`]);
  });

  it('carrefour: usa el slug anterior a /R-<id>/p', () => {
    const c = 'https://www.carrefour.es/supermercado/leche-entera/R-521005803/p';
    expect(proponerCandidatos([c], [ing('leche', 'Leche entera')]).leche).toEqual([c]);
  });

  it('máximo y vacíos', () => {
    const urls = [1, 2, 3, 4, 5].map((n) => `${A}arroz-${n}.html`);
    const r = proponerCandidatos(urls, [ing('arroz', 'Arroz'), ing('kiwi', 'Kiwi')]);
    expect(r.arroz).toHaveLength(3);
    expect(r.kiwi).toEqual([]);
  });
});

describe('SITEMAPS.esProducto', () => {
  it('aldi', () => {
    const f = SITEMAPS.aldi!.esProducto;
    expect(f('https://www.aldi.es/producto/leche-entera-872200.html')).toBe(true);
    expect(f('https://www.aldi.es/productos/lacteos.html')).toBe(false);
  });
  it('carrefour', () => {
    const f = SITEMAPS.carrefour!.esProducto;
    expect(f('https://www.carrefour.es/supermercado/leche-entera/R-521005803/p')).toBe(true);
    expect(f('https://www.carrefour.es/supermercado/la-despensa/cat20001/c')).toBe(false);
  });
});

describe('soloProductosDe', () => {
  it('solo https del host de la cadena y que sean de producto; ignora las mal formadas', () => {
    const buenas = ['https://www.aldi.es/producto/leche-entera-872200.html'];
    const malas = [
      'https://evil.example/producto/leche-entera-872200.html',
      'http://www.aldi.es/producto/leche-entera-872200.html',
      'https://www.aldi.es.evil.example/producto/leche-entera-872200.html',
      'https://www.aldi.es@evil.example/producto/leche-entera-872200.html',
      'esto no es una url',
      'https://www.aldi.es/productos/lacteos.html',
    ];
    expect(soloProductosDe([...malas, ...buenas], 'aldi')).toEqual(buenas);
  });
});

describe('descomprimir', () => {
  it('descomprime solo si empieza por la marca gzip', () => {
    const xml = new TextEncoder().encode('<urlset/>');
    expect(descomprimir(new Uint8Array(zlib.gzipSync(xml)))).toEqual(xml);
    expect(descomprimir(xml)).toEqual(xml);
  });
});
