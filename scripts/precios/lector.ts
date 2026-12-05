// Lector de precios de fichas de supermercado (uso personal). Toda la red pasa por `op.pedir`.
import type { Cadena, PrecioLector, Producto } from '../../src/core/types';
import { extraerPrecio } from './jsonld';
import { permitido } from './robots';

export const AGENTE = 'menu-semanal-precios';
export const USER_AGENT =
  'menu-semanal-precios/1.0 (+https://github.com/marcosvil01/menu-semanal; uso personal)';
export const PAUSA_MS = 3000;
export const HOSTS_LECTOR: Partial<Record<Cadena, string>> = {
  aldi: 'www.aldi.es',
  carrefour: 'www.carrefour.es',
};

// Estados que cuentan como bloqueo: se detiene la cadena (también cualquier 5xx).
export const ESTADOS_BLOQUEO = [401, 403, 429, 451];
export const esBloqueo = (status: number) => status >= 500 || ESTADOS_BLOQUEO.includes(status);

export interface Respuesta {
  status: number;
  texto: string;
  urlFinal: string;
}
export interface OpcionesLector {
  pedir(url: string): Promise<Respuesta>;
  esperar(ms: number): Promise<void>;
  hoy: string;
  anteriores?: PrecioLector[];
}
export interface InformeLector {
  precios: PrecioLector[];
  fallos: { producto: string; motivo: string }[];
  bloqueadas: Cadena[];
  leidos: number;
}

const ORDEN: Cadena[] = ['aldi', 'carrefour'];
const REDIRECCIONES = [301, 302, 303, 307, 308];

export async function leerPrecios(productos: Producto[], op: OpcionesLector): Promise<InformeLector> {
  const anteriores = op.anteriores ?? [];
  const fallos: InformeLector['fallos'] = [];
  const bloqueadas: Cadena[] = [];
  const nuevos = new Map<string, PrecioLector>();
  let primera = true;

  // Pausa antes de cada petición salvo la primera de la ejecución.
  async function pedir(url: string): Promise<Respuesta | null> {
    if (!primera) await op.esperar(PAUSA_MS);
    primera = false;
    try {
      return await op.pedir(url);
    } catch {
      return null;
    }
  }

  for (const cadena of ORDEN) {
    const host = HOSTS_LECTOR[cadena]!;
    let robots: string | undefined; // undefined = aún no pedido
    let motivoBloqueo: string | undefined;
    const bloquear = (motivo: string) => {
      motivoBloqueo = motivo;
      bloqueadas.push(cadena);
    };
    const delaCadena = productos.filter((p) => p.cadena === cadena).sort((a, b) => a.id.localeCompare(b.id));

    for (const prod of delaCadena) {
      const falla = (motivo: string) => fallos.push({ producto: prod.id, motivo });
      let url: URL | undefined;
      try {
        url = new URL(prod.url ?? '');
      } catch {
        // sin url o ilegible: se rechaza abajo
      }
      if (!url || url.protocol !== 'https:' || url.host !== host) {
        falla(`URL no válida para ${cadena}`);
        continue;
      }
      if (motivoBloqueo) {
        falla(motivoBloqueo);
        continue;
      }

      if (robots === undefined) {
        const r = await pedir(`https://${host}/robots.txt`);
        if (r?.status === 200) robots = r.texto;
        else if (r?.status === 404) robots = '';
        else {
          bloquear('robots.txt no disponible');
          falla(motivoBloqueo!);
          continue;
        }
      }
      if (!permitido(robots, AGENTE, url.pathname + url.search)) {
        falla('robots.txt no lo permite');
        continue;
      }

      const r = await pedir(url.href);
      if (!r) falla('sin respuesta');
      else if (r.status === 404 || r.status === 410) falla('la ficha ya no existe');
      else if (esBloqueo(r.status)) {
        bloquear(`${cadena} ha bloqueado el acceso`);
        falla(motivoBloqueo!);
      } else if (REDIRECCIONES.includes(r.status)) falla('la ficha redirige a otra página');
      else if (r.status !== 200) falla(`HTTP ${r.status}`);
      else {
        let pagina: ReturnType<typeof extraerPrecio> = null;
        try {
          pagina = extraerPrecio(r.texto);
        } catch {
          // ficha ilegible: se trata como sin precio
        }
        if (!pagina || pagina.euros >= 1000) {
          falla('la ficha no trae precio');
          continue;
        }
        const previo = ultimo(anteriores, prod.id);
        if (previo && (pagina.euros / previo.euros > 3 || pagina.euros / previo.euros < 1 / 3)) {
          falla(`salto de precio sospechoso (${previo.euros} € → ${pagina.euros} €)`);
        } else {
          nuevos.set(prod.id, { producto: prod.id, euros: pagina.euros, fecha: op.hoy });
        }
      }
    }
  }

  return {
    precios: [...anteriores.filter((a) => !nuevos.has(a.producto)), ...nuevos.values()],
    fallos,
    bloqueadas,
    leidos: nuevos.size,
  };
}

// Último precio conocido del producto (fecha más reciente).
function ultimo(lista: PrecioLector[], id: string): PrecioLector | undefined {
  return lista.filter((p) => p.producto === id).sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
}
