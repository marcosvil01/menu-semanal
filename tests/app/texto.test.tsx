import { expect, it } from 'vitest';
import { minuscula, normalizar, num } from '../../src/app/datos/texto';
import precios from '../../src/app/datos/precios.ts?raw';
import despensa from '../../src/app/pantallas/Despensa.tsx?raw';
import pantallaPrecios from '../../src/app/pantallas/Precios.tsx?raw';

it('normalizar quita tildes, espacios de los extremos y mayúsculas', () => {
  expect(normalizar('  Plátano Ñoño ')).toBe('platano nono');
});

it('hay una sola función de normalizar: las pantallas la importan de datos/texto', () => {
  for (const [nombre, src] of [['Despensa', despensa], ['Precios', pantallaPrecios]]) {
    expect(src, nombre).toContain("from '../datos/texto'");
    expect(src, nombre).not.toContain("normalize('NFD')");
  }
  expect(precios).not.toContain("normalize('NFD')");
});

it('num: coma decimal y como mucho dos decimales', () => {
  expect(num(1.5)).toBe('1,5');
  expect(num(2)).toBe('2');
  expect(num(0.333333)).toBe('0,33');
  expect(num(1234.5)).toBe('1234,5');
});

it('minuscula pasa solo la primera letra a minúscula', () => {
  expect(minuscula('Lunes')).toBe('lunes');
  expect(minuscula('DOMINGO')).toBe('dOMINGO');
  expect(minuscula('')).toBe('');
});
