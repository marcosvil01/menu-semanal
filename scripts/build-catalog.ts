// Lee data/, valida el catálogo y lo empaqueta en public/data/catalogo.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validarCatalogo } from '../src/core/catalogo';
import type { Catalogo, Ingrediente, Producto, Receta } from '../src/core/types';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Lee un JSON; si falta o no es válido, anota el error con el nombre del archivo y devuelve undefined. */
function leer(dir: string, rel: string, errores: string[]): unknown {
  let texto: string;
  try {
    texto = fs.readFileSync(path.join(dir, rel), 'utf8');
  } catch {
    errores.push(`${rel}: no se puede leer`);
    return undefined;
  }
  try {
    return JSON.parse(texto);
  } catch {
    errores.push(`${rel}: JSON no válido`);
    return undefined;
  }
}

const jsonDe = (dir: string, sub: string): string[] =>
  fs.existsSync(path.join(dir, sub)) ? fs.readdirSync(path.join(dir, sub)).filter((f) => f.endsWith('.json')).sort() : [];

export function construirCatalogo(dir: string): { catalogo: Catalogo; errores: string[] } {
  const errores: string[] = [];
  const catalogo: Catalogo = { ingredientes: [], recetas: [], productos: [] };
  const archivoDe = new Map<string, string>(); // "tipo id" → archivo, para nombrarlo en los errores de validarCatalogo

  const ingredientes = leer(dir, 'ingredientes.json', errores);
  if (ingredientes !== undefined) {
    if (Array.isArray(ingredientes)) {
      catalogo.ingredientes = ingredientes as Ingrediente[];
      for (const i of catalogo.ingredientes) if (!archivoDe.has(`ingrediente ${i.id}`)) archivoDe.set(`ingrediente ${i.id}`, 'ingredientes.json');
    } else errores.push('ingredientes.json: debe ser una lista');
  }

  for (const f of jsonDe(dir, 'recetas')) {
    const rel = `recetas/${f}`;
    const r = leer(dir, rel, errores) as Receta | undefined;
    if (r === undefined) continue;
    if (typeof r !== 'object' || r === null || Array.isArray(r)) { errores.push(`${rel}: debe ser un objeto`); continue; }
    if (r.id !== f.slice(0, -'.json'.length)) errores.push(`${rel}: el id '${r.id}' no coincide con el nombre del archivo`);
    catalogo.recetas.push(r);
    if (!archivoDe.has(`receta ${r.id}`)) archivoDe.set(`receta ${r.id}`, rel);
  }

  for (const f of jsonDe(dir, 'productos')) {
    const rel = `productos/${f}`;
    const ps = leer(dir, rel, errores);
    if (ps === undefined) continue;
    if (!Array.isArray(ps)) { errores.push(`${rel}: debe ser una lista`); continue; }
    for (const p of ps as Producto[]) {
      catalogo.productos.push(p);
      if (!archivoDe.has(`producto ${p.id}`)) archivoDe.set(`producto ${p.id}`, rel);
    }
  }

  for (const e of validarCatalogo(catalogo)) {
    // los errores empiezan por "<tipo> <id>" o "<tipo> '<id>'"
    const m = /^(ingrediente|receta|producto) '?([^':]+)'?/.exec(e);
    const archivo = m && archivoDe.get(`${m[1]} ${m[2]}`);
    errores.push(archivo ? `${archivo}: ${e}` : e);
  }
  return { catalogo, errores };
}

// Solo se ejecuta al lanzarlo directamente (pnpm catalogo), no al importarlo.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { catalogo, errores } = construirCatalogo(path.join(RAIZ, 'data'));
  if (errores.length > 0) {
    for (const e of errores) console.error(e);
    process.exitCode = 1;
  } else {
    const salida = path.join(RAIZ, 'public', 'data', 'catalogo.json');
    fs.mkdirSync(path.dirname(salida), { recursive: true });
    fs.writeFileSync(salida, JSON.stringify({ version: new Date().toISOString().slice(0, 10), ...catalogo }) + '\n', 'utf8');
    console.log(`Catálogo escrito en public/data/catalogo.json: ${catalogo.ingredientes.length} ingredientes, ${catalogo.recetas.length} recetas, ${catalogo.productos.length} productos`);
  }
}
