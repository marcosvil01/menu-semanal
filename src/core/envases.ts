import type { Oferta } from './precios';

export interface Compra {
  ingrediente: string; necesidad: number; envases: { oferta: Oferta; unidades: number }[];
  euros: number | null; sobrante: number; sinPrecio: boolean;
}

const cent = (euros: number) => Math.round(euros * 100);

/** Combinación entera de envases de mínimo coste que cubre la necesidad (desempate: menos sobrante, menos envases). */
export function elegirEnvases(ingrediente: string, necesidad: number, ofs: Oferta[]): Compra {
  if (necesidad <= 0) return { ingrediente, necesidad, envases: [], euros: 0, sobrante: 0, sinPrecio: false };
  // Un formato por cantidad (el más barato); de mayor a menor para que la búsqueda pode antes.
  const porCantidad = new Map<number, Oferta>();
  for (const o of ofs) {
    if (!(o.cantidad > 0 && o.euros >= 0)) continue; // la poda de abajo necesita precios no negativos
    const previa = porCantidad.get(o.cantidad);
    if (!previa || o.euros < previa.euros) porCantidad.set(o.cantidad, o);
  }
  const formatos = [...porCantidad.values()].sort((a, b) => b.cantidad - a.cantidad);
  if (!formatos.length) return { ingrediente, necesidad, envases: [], euros: null, sobrante: 0, sinPrecio: true };

  const tol = 1e-6 * Math.max(1, necesidad); // el ruido de coma flotante no compra un envase extra
  let mejor: { cents: number; sobrante: number; n: number; unidades: number[] } | undefined;

  // Cota inferior: lo que falta, al céntimo/unidad más barato de los formatos que quedan desde i.
  const minPorUnidad = formatos.map((_, i) => Math.min(...formatos.slice(i).map((f) => cent(f.euros) / f.cantidad)));

  // Búsqueda exhaustiva con poda: se descarta una rama que, aun en el mejor caso, cuesta más que la mejor encontrada.
  const buscar = (i: number, falta: number, cents: number, unidades: number[]) => {
    const f = formatos[i]!;
    const hasta = Math.ceil((falta - tol) / f.cantidad);
    for (let k = i === formatos.length - 1 ? Math.max(0, hasta) : 0; k <= Math.max(0, hasta); k++) {
      const u = [...unidades, k];
      const c = cents + k * cent(f.euros);
      if (mejor && c > mejor.cents) break; // con más unidades solo cuesta más
      const restante = falta - k * f.cantidad;
      if (i < formatos.length - 1) {
        if (!mejor || c + Math.max(0, restante) * minPorUnidad[i + 1]! <= mejor.cents + 1e-9) buscar(i + 1, restante, c, u);
        continue;
      }
      const n = u.reduce((a, b) => a + b, 0);
      const sobrante = Math.max(0, -restante);
      if (!mejor || c < mejor.cents || (c === mejor.cents && (sobrante < mejor.sobrante - tol
        || (Math.abs(sobrante - mejor.sobrante) <= tol && n < mejor.n)))) mejor = { cents: c, sobrante, n, unidades: u };
    }
  };
  buscar(0, necesidad, 0, []);

  const m = mejor!;
  return {
    ingrediente, necesidad,
    envases: formatos.flatMap((oferta, i) => (m.unidades[i] ? [{ oferta, unidades: m.unidades[i]! }] : [])),
    euros: m.cents / 100, sobrante: m.sobrante < tol ? 0 : Math.round(m.sobrante * 1e6) / 1e6, sinPrecio: false,
  };
}

export function totalCompra(c: Compra[]): { euros: number; costeIncompleto: boolean } {
  return {
    euros: c.reduce((a, x) => a + cent(x.euros ?? 0), 0) / 100,
    costeIncompleto: c.some((x) => x.sinPrecio),
  };
}
