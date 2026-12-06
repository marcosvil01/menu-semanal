import { expect, it } from 'vitest';
import { normalizar } from '../../src/app/datos/texto';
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
