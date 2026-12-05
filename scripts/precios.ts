// pnpm precios: lee los precios de las fichas (aldi, carrefour) y los guarda en precios-personales.json.
// Solo para uso personal: el archivo no se publica (está en .gitignore).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crearArchivoPrecios, leerPreciosPersonales } from '../src/core/preciosPersonales';
import type { Cadena, PrecioLector, Producto } from '../src/core/types';
import { construirCatalogo } from './build-catalog';
import { HOSTS_LECTOR, PAUSA_MS, leerPrecios } from './precios/lector';
import { pedirReal } from './precios/red';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = path.join(RAIZ, 'precios-personales.json');
const DIA_MS = 86_400_000;

const dias = (desde: string, hasta: string) => Math.round((Date.parse(hasta) - Date.parse(desde)) / DIA_MS);

/** Por cadena del lector con productos: cuántos hay y cuántos tienen precio de hace menos de 8 días. */
export function resumen(productos: Producto[], precios: PrecioLector[], hoy: string) {
  const fechas = new Map<string, string>();
  for (const p of precios) if (p.fecha > (fechas.get(p.producto) ?? '')) fechas.set(p.producto, p.fecha);
  return (Object.keys(HOSTS_LECTOR) as Cadena[]).flatMap((cadena) => {
    const suyos = productos.filter((p) => p.cadena === cadena);
    if (suyos.length === 0) return [];
    const recientes = suyos.filter((p) => {
      const f = fechas.get(p.id);
      return f !== undefined && dias(f, hoy) < 8;
    }).length;
    return [{ cadena, mapeados: suyos.length, recientes, porcentaje: Math.round((recientes / suyos.length) * 100) }];
  });
}

const esProducto = (x: unknown): x is Producto => {
  const p = x as Record<string, unknown> | null;
  return (
    typeof p === 'object' && p !== null && typeof p.id === 'string' && typeof p.cadena === 'string' &&
    typeof p.ingrediente === 'string' && typeof p.cantidad === 'number' && Number.isFinite(p.cantidad) && p.cantidad > 0
  );
};

/** Productos del archivo de --productos; null (con el error ya impreso) si no es válido. */
function leerProductos(archivo: string): Producto[] | null {
  try {
    const datos: unknown = JSON.parse(fs.readFileSync(archivo, 'utf8'));
    if (Array.isArray(datos) && datos.every(esProducto)) return datos;
  } catch {
    // se informa abajo
  }
  console.error(`${archivo}: debe ser un JSON con una lista de productos (id, cadena, ingrediente y cantidad mayor que 0).`);
  return null;
}

async function main(args: string[]) {
  const hoy = new Date().toISOString().slice(0, 10);
  const i = args.indexOf('--productos');
  let productos: Producto[];
  if (i >= 0) {
    const archivo = args[i + 1];
    const leidos = archivo ? leerProductos(archivo) : null;
    if (!leidos) return void (process.exitCode = 1);
    productos = leidos;
  } else {
    const { catalogo, errores } = construirCatalogo(path.join(RAIZ, 'data'));
    if (errores.length > 0) {
      for (const e of errores) console.error(e);
      return void (process.exitCode = 1);
    }
    productos = catalogo.productos;
  }

  let anteriores: PrecioLector[] = [];
  if (fs.existsSync(SALIDA)) {
    try {
      const r = leerPreciosPersonales(JSON.parse(fs.readFileSync(SALIDA, 'utf8')), { ingredientes: [], recetas: [], productos });
      anteriores = r.precios;
      for (const e of r.errores) console.warn(`Aviso (precios-personales.json): ${e}`);
    } catch {
      console.warn('Aviso: precios-personales.json no es un JSON válido; se ignora.');
    }
  }

  const fichas = productos.filter((p) => p.url && p.cadena in HOSTS_LECTOR).length;
  console.log(`Se pedirán ${fichas} fichas (unos ${Math.ceil((fichas * PAUSA_MS) / 1000)} s).`);

  const informe = await leerPrecios(productos, {
    pedir: pedirReal,
    esperar: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    hoy,
    anteriores,
  });

  fs.writeFileSync(SALIDA, JSON.stringify(crearArchivoPrecios(informe.precios, hoy), null, 2) + '\n', 'utf8');

  const cadenaDe = new Map(productos.map((p) => [p.id, p.cadena]));
  for (const r of resumen(productos, informe.precios, hoy)) {
    const delaCadena = informe.fallos.filter((f) => cadenaDe.get(f.producto) === r.cadena);
    const leidos = informe.precios.filter((p) => cadenaDe.get(p.producto) === r.cadena && p.fecha === hoy).length;
    console.log(`${r.cadena}: ${leidos} leídos, ${delaCadena.length} ${delaCadena.length === 1 ? 'fallo' : 'fallos'}, ${r.porcentaje} % con precio de esta semana`);
    for (const f of delaCadena) console.log(`  ${f.producto}: ${f.motivo}`);
    if (informe.bloqueadas.includes(r.cadena)) console.log(`${r.cadena} ha bloqueado el acceso: no se insiste.`);
  }
  console.log('Escrito precios-personales.json (no lo publiques).');
}

// Solo se ejecuta al lanzarlo directamente (pnpm precios), no al importarlo.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv.slice(2));
}
