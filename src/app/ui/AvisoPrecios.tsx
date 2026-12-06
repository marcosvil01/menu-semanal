import { hayPreciosReales } from '../datos/entrada';
import type { EstadoApp } from '../datos/estado';
import { totalOrientativo } from '../datos/semana';

/** "Precios orientativos…": con semana guardada lo dicen sus propias ofertas (no los precios de ahora, que pueden haber cambiado sin regenerar); sin semana, si hay precios reales. */
export function AvisoPrecios({ estado }: { estado: EstadoApp }) {
  const orientativo = estado.semana ? totalOrientativo(estado.semana) : !hayPreciosReales(estado);
  return orientativo ? <p className="rounded-2xl bg-superficie p-3 text-sm text-aviso">Precios orientativos: añade los tuyos para un coste real.</p> : null;
}
