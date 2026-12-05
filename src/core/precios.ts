import type { Cadena, Catalogo, PrecioLector, PrecioUsuario } from './types';

export interface Oferta {
  producto: string; cadena: Cadena; cantidad: number; euros: number;
  fuente: 'usuario' | 'lector' | 'estimado' | 'orientativo'; fecha: string; antiguo: boolean;
}

const DIAS_ANTIGUO = 21;
const redondea = (n: number) => Math.round(n * 100) / 100;

// Días naturales UTC entre dos fechas ISO (solo cuenta yyyy-mm-dd).
const dias = (desde: string, hasta: string) =>
  (Date.parse(hasta.slice(0, 10)) - Date.parse(desde.slice(0, 10))) / 86_400_000;

// Un precio roto (NaN, negativo, envase vacío) se descarta: mejor sin oferta que con un precio inventado.
const valido = (euros: number, cantidad: number) => Number.isFinite(euros) && euros >= 0 && cantidad > 0;
// Una fecha que no es yyyy-mm-dd no se puede fechar: se trata como antigua.
const esAntiguo = (fecha: string, hoy: string) => !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !(dias(fecha, hoy) <= DIAS_ANTIGUO);

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** Ofertas del nivel de precio más fiable disponible: usuario > lector > estimado > orientativo. */
export function ofertas(
  ingrediente: string, cadena: Cadena, cat: Catalogo, lector: PrecioLector[], usuario: PrecioUsuario[], hoy: string,
): Oferta[] {
  const oferta = (o: Omit<Oferta, 'antiguo'>): Oferta => ({ ...o, antiguo: esAntiguo(o.fecha, hoy) });

  // Usuario: por cada cantidad, su precio más reciente.
  const delUsuario = new Map<number, PrecioUsuario>();
  for (const u of usuario) {
    if (u.cadena !== cadena || u.ingrediente !== ingrediente || !valido(u.euros, u.cantidad)) continue;
    const previo = delUsuario.get(u.cantidad);
    if (!previo || u.fecha > previo.fecha) delUsuario.set(u.cantidad, u);
  }
  if (delUsuario.size) {
    return [...delUsuario.values()].map((u) => oferta({
      producto: `usuario:${ingrediente}:${cadena}:${u.cantidad}`, cadena, cantidad: u.cantidad, euros: u.euros, fuente: 'usuario', fecha: u.fecha,
    }));
  }

  // Lector: productos con precio; si hay varios precios del mismo producto, el último.
  const delLector = (filtro: (c: Cadena) => boolean): Oferta[] => cat.productos
    .filter((p) => p.ingrediente === ingrediente && filtro(p.cadena))
    .flatMap((p) => {
      const ultimo = lector.filter((l) => l.producto === p.id && valido(l.euros, p.cantidad)).reduce<PrecioLector | undefined>(
        (a, l) => (!a || l.fecha > a.fecha ? l : a), undefined);
      return ultimo
        ? [oferta({ producto: p.id, cadena: p.cadena, cantidad: p.cantidad, euros: ultimo.euros, fuente: 'lector', fecha: ultimo.fecha })]
        : [];
    });
  const propias = delLector((c) => c === cadena);
  if (propias.length) return propias;

  // Estimado: solo si la cadena no vende el ingrediente; mediana de las demás cadenas con precio de lector.
  if (!cat.productos.some((p) => p.ingrediente === ingrediente && p.cadena === cadena)) {
    const otras = delLector((c) => c !== cadena);
    if (otras.length) {
      return [oferta({
        producto: `estimado:${ingrediente}:${cadena}`, cadena,
        cantidad: mediana(otras.map((o) => o.cantidad)),
        euros: redondea(mediana(otras.map((o) => o.euros / o.cantidad)) * mediana(otras.map((o) => o.cantidad))),
        fuente: 'estimado', fecha: otras.map((o) => o.fecha).reduce((a, f) => (f < a ? f : a)),
      })];
    }
  }

  const o = cat.ingredientes.find((i) => i.id === ingrediente)?.precioOrientativo;
  return o && valido(o.euros, o.cantidad)
    ? [oferta({ producto: `orientativo:${ingrediente}`, cadena, cantidad: o.cantidad, euros: o.euros, fuente: 'orientativo', fecha: o.fecha })]
    : [];
}

/** Ofertas de un ingrediente en varias cadenas, sin productos repetidos ('orientativo:<ing>' sale igual en cada una). */
export function ofertasEnCadenas(
  ingrediente: string, cadenas: Cadena[], cat: Catalogo, lector: PrecioLector[], usuario: PrecioUsuario[], hoy: string,
): Oferta[] {
  return [...new Map(cadenas.flatMap((c) => ofertas(ingrediente, c, cat, lector, usuario, hoy))
    .map((o) => [o.producto, o] as const)).values()];
}
