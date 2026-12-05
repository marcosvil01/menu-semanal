import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extraerPrecio } from '../../scripts/precios/jsonld';

const ficha = (nombre: string) => readFileSync(`tests/fixtures/paginas/${nombre}.html`, 'utf8');
const ld = (json: string) => `<script type="application/ld+json">${json}</script>`;
const producto = (offers: string, extra = '') =>
  ld(`{"@type":"Product","name":"P"${extra},"offers":${offers}}`);
const oferta = (price: string, moneda = 'EUR') =>
  `{"@type":"Offer","price":${price},"priceCurrency":"${moneda}"}`;

describe('extraerPrecio', () => {
  it('aldi: precio número', () => {
    expect(extraerPrecio(ficha('aldi'))).toEqual({
      euros: 1.11,
      nombre: 'Garbanzos de prueba 500 g',
    });
  });

  it('carrefour: precio texto y gtin13', () => {
    expect(extraerPrecio(ficha('carrefour'))).toEqual({
      euros: 2.22,
      gtin: '0000000000017',
      nombre: 'Lentejas de prueba 400 g',
    });
  });

  it('coma decimal y miles', () => {
    expect(extraerPrecio(producto(oferta('"4,45"')))?.euros).toBe(4.45);
    expect(extraerPrecio(producto(oferta('"1.234,50"')))?.euros).toBe(1234.5);
  });

  it('@graph y array de ofertas', () => {
    const html = ld(
      '{"@graph":[{"@type":["Product"],"offers":[{"@type":"Offer","price":"3.30","priceCurrency":"EUR"}]}]}',
    );
    expect(extraerPrecio(html)?.euros).toBe(3.3);
  });

  it('AggregateOffer usa lowPrice', () => {
    const html = producto(
      '{"@type":"AggregateOffer","lowPrice":"0.99","highPrice":"1.50","priceCurrency":"EUR"}',
    );
    expect(extraerPrecio(html)?.euros).toBe(0.99);
  });

  it('bloque roto se salta', () => {
    expect(extraerPrecio(ld('{roto') + producto(oferta('2.5')))?.euros).toBe(2.5);
  });

  it('gtin alternativo', () => {
    expect(extraerPrecio(producto(oferta('1'), ',"gtin":"123"'))?.gtin).toBe('123');
  });

  it('sin Product, otra moneda, precio 0 o ausente: null', () => {
    expect(extraerPrecio(ld('{"@type":"BreadcrumbList"}'))).toBeNull();
    expect(extraerPrecio(producto(oferta('2.5', 'USD')))).toBeNull();
    expect(extraerPrecio(producto(oferta('0')))).toBeNull();
    expect(extraerPrecio(producto(oferta('"abc"')))).toBeNull();
    expect(extraerPrecio(producto('{"@type":"Offer","priceCurrency":"EUR"}'))).toBeNull();
    expect(extraerPrecio('<html></html>')).toBeNull();
  });

  it('varios productos: precios distintos dan null, iguales dan ese precio', () => {
    expect(extraerPrecio(producto(oferta('1.10')) + producto(oferta('2')))).toBeNull();
    expect(extraerPrecio(producto(oferta('"1.10"')) + producto(oferta('1.1')))?.euros).toBe(1.1);
  });
});
