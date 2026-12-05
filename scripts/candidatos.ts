// pnpm candidatos <aldi|carrefour>: lee los sitemaps públicos de la cadena y escribe candidatos-<cadena>.json
// (hasta 3 URLs por ingrediente) para revisarlas a mano. Solo uso personal: el archivo no se publica.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Cadena } from '../src/core/types';
import { construirCatalogo } from './build-catalog';
import { SITEMAPS, extraerLocs, proponerCandidatos } from './precios/candidatos';
import { AGENTE, HOSTS_LECTOR, PAUSA_MS } from './precios/lector';
import { pedirBytes, pedirReal } from './precios/red';
import { permitido } from './precios/robots';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_HIJOS = 20;
const BLOQUEO = [403, 429, 503];
const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main(args: string[]) {
  const cadena = args[0] as Cadena;
  const sitemap = SITEMAPS[cadena];
  const host = HOSTS_LECTOR[cadena];
  if (!sitemap || !host) return void fail('Uso: pnpm candidatos <aldi|carrefour>');

  const { catalogo, errores } = construirCatalogo(path.join(RAIZ, 'data'));
  if (errores.length > 0) {
    for (const e of errores) console.error(e);
    return void (process.exitCode = 1);
  }

  let primera = true;
  // Una petición cada vez, con pausa antes de todas salvo la primera; null si falla la red.
  async function pedir<T>(f: () => Promise<T>): Promise<T | null> {
    if (!primera) await esperar(PAUSA_MS);
    primera = false;
    try {
      return await f();
    } catch {
      return null;
    }
  }
  const detener = (status: number) => {
    if (BLOQUEO.includes(status)) fail(`${cadena} ha bloqueado el acceso (HTTP ${status}): se detiene la lectura.`);
    else if (status >= 300 && status < 400) fail(`${cadena} redirige a otra página (HTTP ${status}): se detiene la lectura.`);
    else return false;
    return true;
  };

  const robotsResp = await pedir(() => pedirReal(`https://${host}/robots.txt`));
  if (robotsResp && detener(robotsResp.status)) return;
  if (robotsResp?.status !== 200 && robotsResp?.status !== 404) return void fail('robots.txt no disponible: no se sigue.');
  const robots = robotsResp.status === 200 ? robotsResp.texto : '';

  // Devuelve el XML, o null si hay que parar (mensaje ya impreso) o saltar este sitemap (omitido = true).
  async function bajar(url: string): Promise<{ xml: string } | { omitido: string } | null> {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.host !== host) return { omitido: 'no es del mismo host' };
    if (!permitido(robots, AGENTE, u.pathname + u.search)) return { omitido: 'robots.txt no lo permite' };
    const r = await pedir(() => pedirBytes(url));
    if (!r) return { omitido: 'sin respuesta' };
    if (detener(r.status)) return null;
    if (r.status !== 200) return { omitido: `HTTP ${r.status}` };
    try {
      const bytes = u.pathname.endsWith('.gz') ? zlib.gunzipSync(r.bytes) : r.bytes;
      return { xml: new TextDecoder().decode(bytes) };
    } catch {
      return { omitido: 'no se pudo descomprimir' };
    }
  }

  const raiz = await bajar(sitemap.indice);
  if (!raiz) return;
  if ('omitido' in raiz) return void fail(`Índice de sitemaps no disponible: ${raiz.omitido}.`);
  const { tipo, locs } = extraerLocs(raiz.xml);
  let urls = tipo === 'urls' ? locs : [];
  if (tipo === 'indice') {
    if (locs.length > MAX_HIJOS) console.warn(`Aviso: el índice tiene ${locs.length} sitemaps; se leen solo los ${MAX_HIJOS} primeros.`);
    for (const hijo of locs.slice(0, MAX_HIJOS)) {
      const r = await bajar(hijo);
      if (!r) return;
      if ('omitido' in r) console.warn(`Aviso: se omite ${hijo}: ${r.omitido}.`);
      else urls = urls.concat(extraerLocs(r.xml).locs);
    }
  }

  const productos = urls.filter((u) => {
    try {
      return sitemap.esProducto(u);
    } catch {
      return false;
    }
  });
  const candidatos = proponerCandidatos(productos, catalogo.ingredientes);
  const salida = path.join(RAIZ, `candidatos-${cadena}.json`);
  fs.writeFileSync(salida, JSON.stringify(candidatos, null, 2) + '\n', 'utf8');
  const con = Object.values(candidatos).filter((c) => c.length > 0).length;
  console.log(`${cadena}: ${productos.length} productos en los sitemaps; ${con} de ${catalogo.ingredientes.length} ingredientes con candidatas.`);
  console.log(`Escrito candidatos-${cadena}.json: revísalo a mano (no lo publiques).`);
}

function fail(mensaje: string) {
  console.error(mensaje);
  process.exitCode = 1;
}

// Solo se ejecuta al lanzarlo directamente (pnpm candidatos), no al importarlo.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv.slice(2));
}
