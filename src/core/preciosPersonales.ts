import type { Catalogo, PrecioLector } from './types';

export interface ArchivoPrecios {
  formato: 'menu-semanal/precios';
  version: 1;
  generado: string;
  precios: PrecioLector[];
}

const MAX_ENTRADAS = 20000;
const MAX_ERRORES = 20;
const FORMATO_NO_VALIDO = 'El archivo no es de precios de menu-semanal (o es de otra versión).';
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Una entrada por producto (la de fecha mayor), ordenadas por producto. */
function ultimosPorProducto(precios: PrecioLector[]): PrecioLector[] {
  const ultimo = new Map<string, PrecioLector>();
  for (const p of precios) {
    const previo = ultimo.get(p.producto);
    if (!previo || p.fecha > previo.fecha) ultimo.set(p.producto, p);
  }
  return [...ultimo.values()].sort((a, b) => (a.producto < b.producto ? -1 : a.producto > b.producto ? 1 : 0));
}

export function crearArchivoPrecios(precios: PrecioLector[], hoy: string): ArchivoPrecios {
  return { formato: 'menu-semanal/precios', version: 1, generado: hoy, precios: ultimosPorProducto(precios) };
}

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Lee un archivo de precios que trae el usuario. Nunca lanza: descarta lo que no cumple y lo cuenta en `errores`. Deja una entrada por producto (la más reciente). */
export function leerPreciosPersonales(datos: unknown, cat: Catalogo): { precios: PrecioLector[]; errores: string[] } {
  if (!esObjeto(datos) || datos.formato !== 'menu-semanal/precios' || datos.version !== 1) {
    return { precios: [], errores: [FORMATO_NO_VALIDO] };
  }
  const { precios: entradas } = datos;
  if (!Array.isArray(entradas)) return { precios: [], errores: ['El archivo no tiene una lista de precios.'] };
  if (entradas.length > MAX_ENTRADAS) {
    return { precios: [], errores: [`El archivo tiene demasiadas entradas (más de ${MAX_ENTRADAS}).`] };
  }

  const conocidos = new Set(cat.productos.map((p) => p.id));
  const precios: PrecioLector[] = [];
  const errores: string[] = [];
  entradas.forEach((e: unknown, i) => {
    const motivo = !esObjeto(e)
      ? 'no es un objeto'
      : typeof e.producto !== 'string' || !conocidos.has(e.producto)
        ? 'producto desconocido'
        : typeof e.euros !== 'number' || !Number.isFinite(e.euros) || e.euros <= 0 || e.euros >= 1000
          ? 'euros debe ser un número mayor que 0 y menor que 1000'
          : typeof e.fecha !== 'string' || !FECHA.test(e.fecha)
            ? 'fecha debe ser yyyy-mm-dd'
            : null;
    if (motivo === null) precios.push({ producto: (e as PrecioLector).producto, euros: (e as PrecioLector).euros, fecha: (e as PrecioLector).fecha });
    else errores.push(`Entrada ${i}: ${motivo}`);
  });

  if (errores.length > MAX_ERRORES) {
    const resto = errores.length - MAX_ERRORES;
    errores.length = MAX_ERRORES;
    errores.push(`… y ${resto} más`);
  }
  return { precios: ultimosPorProducto(precios), errores };
}
