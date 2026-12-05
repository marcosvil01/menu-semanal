import type { AlergenoId, Catalogo, Ingrediente, NivelAlergeno, Receta, Variante } from './types';

// Los 14 alérgenos de declaración obligatoria (Reglamento UE 1169/2011).
export const ALERGENOS: readonly AlergenoId[] = [
  'gluten', 'crustaceos', 'huevo', 'pescado', 'cacahuete', 'soja', 'leche',
  'frutos_cascara', 'apio', 'mostaza', 'sesamo', 'sulfitos', 'altramuz', 'moluscos',
];

export type MapaAlergenos = Record<AlergenoId, NivelAlergeno | null>;

// Orden de gravedad: contiene > desconocido > trazas > null.
const GRAVEDAD: Record<NivelAlergeno, number> = { trazas: 1, desconocido: 2, contiene: 3 };

const mapaVacio = (): MapaAlergenos => Object.fromEntries(ALERGENOS.map((a) => [a, null])) as MapaAlergenos;

/** Niveles de los 14 alérgenos de un ingrediente. Sin revisar: todo 'desconocido' (peor caso). */
export function alergenosDeIngrediente(i: Ingrediente): MapaAlergenos {
  const m = mapaVacio();
  for (const a of ALERGENOS) m[a] = i.alergenosRevisado ? (i.alergenos[a] ?? null) : 'desconocido';
  return m;
}

/** Ingredientes de la receta, tras aplicar la variante. Lanza si algo no existe: no se puede juzgar a ciegas. */
export function ingredientesDeReceta(r: Receta, cat: Catalogo, variante?: Variante): Ingrediente[] {
  const porId = new Map(cat.ingredientes.map((i) => [i.id, i]));
  return r.ingredientes.map((l) => {
    const id = variante?.sustituye[l.ingrediente] ?? l.ingrediente;
    const ing = porId.get(id);
    if (!ing) throw new Error(`receta ${r.id}: ingrediente '${id}' no existe en el catálogo`);
    return ing;
  });
}

/** Peor caso por alérgeno sobre todos los ingredientes (los opcionales cuentan). */
export function alergenosDeReceta(r: Receta, cat: Catalogo, variante?: Variante): MapaAlergenos {
  const m = mapaVacio();
  for (const ing of ingredientesDeReceta(r, cat, variante)) {
    const mi = alergenosDeIngrediente(ing);
    for (const a of ALERGENOS) {
      const n = mi[a];
      if (n && (!m[a] || GRAVEDAD[n] > GRAVEDAD[m[a]!])) m[a] = n;
    }
  }
  return m;
}
