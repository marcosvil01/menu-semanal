import { ALERGENOS, alergenosDeReceta, type AlergenoId, type Catalogo, type ComidaPlan, type NivelAlergeno, type Receta } from '../../core';
import { ALERGENO_NOMBRE } from '../textos';

const GRAVEDAD: Record<NivelAlergeno, number> = { trazas: 1, desconocido: 2, contiene: 3 };
const ROTULO: [NivelAlergeno, string][] = [['contiene', 'Contiene'], ['trazas', 'Puede contener'], ['desconocido', 'Sin datos']];
const SIN_DATOS = ['Sin datos de alérgenos.'];

/** Peor nivel de cada alérgeno entre las variantes que come cada comensal (la base si no hay comensales o la variante no existe), en frases. */
export function frasesAlergenos(c: ComidaPlan, receta: Receta | undefined, cat: Catalogo): string[] {
  if (!receta) return SIN_DATOS;
  const peor = new Map<AlergenoId, NivelAlergeno>();
  try {
    for (const vid of new Set(c.comensales.map((m) => m.variante))) {
      const mapa = alergenosDeReceta(receta, cat, receta.variantes?.find((v) => v.id === vid));
      for (const a of ALERGENOS) {
        const n = mapa[a], previo = peor.get(a);
        if (n && (!previo || GRAVEDAD[n] > GRAVEDAD[previo])) peor.set(a, n);
      }
    }
    if (c.comensales.length === 0) {
      for (const [a, n] of Object.entries(alergenosDeReceta(receta, cat)) as [AlergenoId, NivelAlergeno | null][]) if (n) peor.set(a, n);
    }
  } catch { return SIN_DATOS; } // un ingrediente que ya no está en el catálogo: no se puede juzgar a ciegas
  return ROTULO.flatMap(([nivel, rotulo]) => {
    const lista = ALERGENOS.filter((a) => peor.get(a) === nivel).map((a) => ALERGENO_NOMBRE[a].toLowerCase());
    return lista.length ? [`${rotulo}: ${lista.join(', ')}`] : [];
  });
}
