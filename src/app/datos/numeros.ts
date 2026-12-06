export interface OpcionesNumero {
  /** Como mucho este número de decimales. */
  decimales?: number;
  /** Sin parte decimal. */
  entero?: boolean;
  /** Mínimo, inclusivo. */
  min?: number;
  /** Máximo, inclusivo (por defecto `Number.MAX_SAFE_INTEGER`; con `Infinity` un número que desborda sale como `Infinity`). */
  max?: number;
}

const MILES = /^[1-9]\d{0,2}(\.\d{3})+$/; // "1.000", "12.500", "1.234.567"

/**
 * Número escrito a mano, a la española: "1,5" y "1.5" son 1,5; "1.000" y "12.500" son miles; con coma, la coma es el decimal y los puntos son miles ("1.000,50"). Sin signo ni exponente.
 * Devuelve null si el texto no es un número o queda fuera de las opciones.
 */
export function leerNumero(texto: string, { decimales, entero = false, min, max = Number.MAX_SAFE_INTEGER }: OpcionesNumero = {}): number | null {
  const t = texto.trim();
  const [parteEntera, resto, ...demas] = t.split(',');
  if (parteEntera === undefined || demas.length > 0) return null;
  let cifras: string, fraccion = '';
  if (resto !== undefined) {
    // Con coma: los puntos solo pueden ser miles.
    if (!/^\d+$/.test(resto) || !(/^\d+$/.test(parteEntera) || MILES.test(parteEntera))) return null;
    cifras = parteEntera.replaceAll('.', '');
    fraccion = resto;
  } else if (MILES.test(t)) {
    cifras = t.replaceAll('.', '');
  } else {
    const m = /^(\d+)(?:\.(\d+))?$/.exec(t);
    if (!m) return null;
    cifras = m[1]!;
    fraccion = m[2] ?? '';
  }
  if (decimales !== undefined && fraccion.length > decimales) return null;
  const n = Number(fraccion ? `${cifras}.${fraccion}` : cifras);
  if (Number.isNaN(n) || (entero && !Number.isInteger(n))) return null;
  if ((min !== undefined && n < min) || n > max) return null;
  return n;
}
