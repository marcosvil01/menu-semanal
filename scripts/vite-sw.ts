// Plugin de Vite: al terminar el build escribe dist/sw.js con la lista de todo lo que hay en dist/ y un hash como versión.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { codigoSW, listaPrecache } from './sw-codigo';

export interface ArchivoDist { ruta: string; contenido: Uint8Array }

/** Hash corto (sha-256, 10 hex) de cada ruta y su contenido, en orden de ruta: cualquier cambio en dist/ cambia la versión. */
export function versionDe(archivos: ArchivoDist[]): string {
  const h = createHash('sha256');
  for (const a of [...archivos].sort((x, y) => (x.ruta < y.ruta ? -1 : x.ruta > y.ruta ? 1 : 0))) {
    h.update(a.ruta);
    h.update(a.contenido);
  }
  return h.digest('hex').slice(0, 10);
}

function leerDist(dir: string, base = dir): ArchivoDist[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const completa = path.join(dir, d.name);
    if (d.isDirectory()) return leerDist(completa, base);
    return [{ ruta: path.relative(base, completa).split(path.sep).join('/'), contenido: fs.readFileSync(completa) }];
  });
}

export function serviceWorker(): Plugin {
  let salida = 'dist';
  let emergencia = false; // hay un public/sw.js: es el de emergencia del README y manda sobre el generado
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved(config) {
      salida = path.resolve(config.root, config.build.outDir);
      emergencia = config.publicDir !== '' && fs.existsSync(path.join(config.publicDir, 'sw.js')); // publicDir es '' si está desactivada
    },
    closeBundle() {
      if (emergencia) {
        console.warn('public/sw.js presente: no se genera el service worker (modo emergencia)');
        return; // Vite ya lo ha copiado a dist/
      }
      const archivos = leerDist(salida).filter((a) => a.ruta !== 'sw.js');
      const version = versionDe(archivos);
      const lista = listaPrecache(archivos.map((a) => a.ruta));
      fs.writeFileSync(path.join(salida, 'sw.js'), codigoSW(lista, version));
    },
  };
}
