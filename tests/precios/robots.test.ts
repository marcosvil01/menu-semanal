import { describe, expect, it } from 'vitest';
import { permitido } from '../../scripts/precios/robots';

const AG = 'menu-semanal-precios';

describe('permitido', () => {
  it('robots vacío permite todo', () => {
    expect(permitido('', AG, '/x')).toBe(true);
  });

  it('junta varios grupos de *', () => {
    const txt = [
      'User-agent:*',
      'Disallow: /buscador/',
      '',
      'User-agent:*',
      'Disallow: /*-euros-a-*',
      '',
      'User-agent:*',
      'Disallow: /*?sort=*',
    ].join('\n');
    expect(permitido(txt, AG, '/buscador/leche')).toBe(false);
    expect(permitido(txt, AG, '/supermercado/leche-2-euros-a-3/R-1/p')).toBe(false);
    expect(permitido(txt, AG, '/c?sort=asc')).toBe(false);
    expect(permitido(txt, AG, '/supermercado/leche-entera/R-521/p')).toBe(true);
  });

  it('comodín y fin de ruta', () => {
    const a = 'User-agent: *\nDisallow: /can$';
    expect(permitido(a, AG, '/can')).toBe(false);
    expect(permitido(a, AG, '/canela')).toBe(true);
    const b = 'User-agent: *\nDisallow: /*?*filters';
    expect(permitido(b, AG, '/productos.html?x=1&filters=a')).toBe(false);
  });

  it('gana la más larga y Allow en empate', () => {
    const a = 'User-agent: *\nDisallow: /producto/\nAllow: /producto/leche';
    expect(permitido(a, AG, '/producto/leche-1.html')).toBe(true);
    expect(permitido(a, AG, '/producto/pan.html')).toBe(false);
    const b = 'User-agent: *\nDisallow: /a\nAllow: /a';
    expect(permitido(b, AG, '/a')).toBe(true);
  });

  it('grupo propio antes que *', () => {
    const txt = 'User-agent: *\nDisallow: /\n\nUser-agent: Menu-Semanal-Precios\nDisallow: /privado';
    expect(permitido(txt, AG, '/producto/x')).toBe(true);
    expect(permitido(txt, AG, '/privado')).toBe(false);
  });

  it('bots nombrados no afectan', () => {
    const txt = 'User-agent: MJ12bot\nDisallow: /\n\nUser-agent: *\nDisallow: /basket';
    expect(permitido(txt, AG, '/products/x/1')).toBe(true);
  });

  it('Disallow vacío', () => {
    expect(permitido('User-agent: *\nDisallow:', AG, '/x')).toBe(true);
  });
});
