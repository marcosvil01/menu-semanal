import type { Catalogo } from '../../core';
import type { EstadoApp } from '../datos/estado';
import { sinPrecios } from '../datos/lista';
import { totalOrientativo } from '../datos/semana';
import { euros, sinCentimos } from '../textos';
import { AvisoPrecios } from './AvisoPrecios';

/** Todo lo de precios de la semana en un solo sitio, por orden: total, aviso orientativo, coste incompleto y los ingredientes sin precio (plegados). Sin semana no pinta nada. */
export function BloquePrecios({ estado, cat, etiqueta, conPresupuesto = false }: { estado: EstadoApp; cat: Catalogo; etiqueta: 'Compra' | 'Total'; conPresupuesto?: boolean }) {
  const { semana } = estado;
  if (!semana) return null;
  const { compra, euros: total } = semana.resultado;
  const nombres = new Map(cat.ingredientes.map((i) => [i.id, i.nombre]));
  const faltan = compra.filter((c) => c.sinPrecio).map((c) => nombres.get(c.ingrediente) ?? c.ingrediente);
  const ninguno = sinPrecios(compra);
  const { presupuesto } = estado.ajustes;
  return (
    <div role="group" aria-label="Precios" className="flex flex-col gap-1 rounded-2xl bg-superficie p-3">
      <p className="font-medium">
        {ninguno ? 'Sin precios todavía' : `${etiqueta}: ${euros(total)}${conPresupuesto && presupuesto !== null ? ` de ${sinCentimos(presupuesto)}` : ''}${totalOrientativo(semana) ? ' (orientativo)' : ''}`}
      </p>
      <AvisoPrecios estado={estado} />
      {faltan.length > 0 && !ninguno && <p className="text-sm text-aviso">Coste incompleto: faltan precios de algunos ingredientes.</p>}
      {faltan.length > 0 && (
        <details className="text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center focus-visible:outline-2 focus-visible:outline-acento">
            {faltan.length === 1 ? '1 ingrediente sin precio' : `${faltan.length} ingredientes sin precio`}
          </summary>
          <ul className="list-disc pl-5">{faltan.map((n, i) => <li key={i}>{n}</li>)}</ul>
        </details>
      )}
    </div>
  );
}
