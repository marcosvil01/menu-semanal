import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { construirCatalogo } from '../../scripts/build-catalog';
import { catalogo } from '../fixtures/catalogo';

const DATA = path.resolve(__dirname, '../../data');
const temporales: string[] = [];
afterEach(() => { for (const d of temporales.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

/** Copia data/ a un directorio temporal para poder romperlo. */
const copiaTemporal = (): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'catalogo-'));
  temporales.push(dir);
  fs.cpSync(DATA, dir, { recursive: true });
  return dir;
};

describe('construirCatalogo', () => {
  it('data/ no tiene errores y reproduce el catálogo del fixture', () => {
    const { catalogo: c, errores } = construirCatalogo(DATA);
    expect(errores).toEqual([]);
    expect(c.ingredientes).toEqual(catalogo.ingredientes);
    expect(c.recetas).toHaveLength(catalogo.recetas.length);
    expect(c.productos).toHaveLength(catalogo.productos.length);
  });

  it('una receta con un ingrediente inexistente da un error con el nombre del archivo', () => {
    const dir = copiaTemporal();
    const f = path.join(dir, 'recetas', 'yogur_miel.json');
    const r = JSON.parse(fs.readFileSync(f, 'utf8'));
    r.ingredientes[0].ingrediente = 'unicornio';
    fs.writeFileSync(f, JSON.stringify(r));
    const { errores } = construirCatalogo(dir);
    expect(errores).toEqual([expect.stringMatching(/^recetas\/yogur_miel\.json: .*unicornio/)]);
  });

  it('un JSON no válido da un error con el nombre del archivo', () => {
    const dir = copiaTemporal();
    fs.writeFileSync(path.join(dir, 'recetas', 'gazpacho.json'), '{ roto');
    expect(construirCatalogo(dir).errores).toContain('recetas/gazpacho.json: JSON no válido');
  });

  it('una receta cuyo id no coincide con el nombre del archivo da error', () => {
    const dir = copiaTemporal();
    fs.renameSync(path.join(dir, 'recetas', 'gazpacho.json'), path.join(dir, 'recetas', 'otro.json'));
    expect(construirCatalogo(dir).errores).toEqual([expect.stringMatching(/^recetas\/otro\.json: .*'gazpacho'/)]);
  });

  it('un error de producto o de ingrediente nombra su archivo', () => {
    const dir = copiaTemporal();
    const f = path.join(dir, 'productos', 'aldi.json');
    const p = JSON.parse(fs.readFileSync(f, 'utf8'));
    p[0].cantidad = 0;
    fs.writeFileSync(f, JSON.stringify(p));
    expect(construirCatalogo(dir).errores).toEqual([expect.stringMatching(/^productos\/aldi\.json: producto /)]);
  });
});
