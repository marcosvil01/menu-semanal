// Comprobación independiente del menú: NO importa dietas.ts ni alergenos.ts, para que un fallo en
// ellos no se valide a sí mismo. Lee los datos del catálogo y usa su propia copia de las exclusiones.
import type { ComidaPlan } from './cantidades';
import type { AlergenoId, Catalogo, DietaId, EtiquetaIng, Ingrediente, Persona, Receta } from './types';

const ALERGENOS: AlergenoId[] = ['gluten', 'crustaceos', 'huevo', 'pescado', 'cacahuete', 'soja', 'leche',
  'frutos_cascara', 'apio', 'mostaza', 'sesamo', 'sulfitos', 'altramuz', 'moluscos'];
const VEG: EtiquetaIng[] = ['carne', 'cerdo', 'pescado', 'marisco', 'gelatina'];
const DIETAS: Record<DietaId, { etiquetas: EtiquetaIng[]; alergenos: AlergenoId[] }> = {
  vegetariana: { etiquetas: VEG, alergenos: [] },
  vegana: { etiquetas: [...VEG, 'huevo', 'lacteo', 'miel', 'origen_animal'], alergenos: [] },
  pescetariana: { etiquetas: ['carne', 'cerdo', 'gelatina'], alergenos: [] },
  sin_gluten: { etiquetas: [], alergenos: ['gluten'] },
  sin_lactosa: { etiquetas: ['lactosa'], alergenos: [] },
  halal: { etiquetas: ['cerdo', 'alcohol', 'gelatina'], alergenos: [] },
  embarazo: { etiquetas: ['pescado_alto_mercurio', 'crudo_riesgo', 'alcohol'], alergenos: [] },
  nino: { etiquetas: ['alcohol'], alergenos: [] },
};
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

// Peor caso: sin revisar, o cualquier nivel anotado (contiene, trazas, desconocido), cuenta como presente.
const lleva = (i: Ingrediente, a: AlergenoId) => !i.alergenosRevisado || Boolean(i.alergenos[a]);

/** Errores en español de un plan; vacío si todos los comensales de todas las comidas están a salvo. Nunca lanza. */
export function validarPlan(comidas: ComidaPlan[], personas: Persona[], cat: Catalogo): string[] {
  const errores = new Set<string>(); // las tandas repiten comensales: sin duplicados
  const ings = new Map(cat.ingredientes.map((i) => [i.id, i]));
  const recetas = new Map<string, Receta>(cat.recetas.map((r) => [r.id, r]));
  const gente = new Map(personas.map((p) => [p.id, p]));
  if (gente.size !== personas.length) errores.add('hay personas con el mismo id: no se puede saber a quién se sirve cada plato');

  for (const c of comidas) {
    const donde = `${DIAS[c.dia] ?? `Día ${c.dia}`} ${c.franja}`;
    const receta = recetas.get(c.receta);
    if (!receta) { errores.add(`${donde}: la receta '${c.receta}' no existe en el catálogo`); continue; }
    for (const { persona: id, variante } of c.comensales) {
      const p = gente.get(id);
      if (!p) { errores.add(`${donde}: ${receta.nombre} tiene un comensal '${id}' que no existe`); continue; }
      const v = variante === 'base' ? undefined : receta.variantes?.find((x) => x.id === variante);
      if (variante !== 'base' && !v) {
        errores.add(`${donde}: ${receta.nombre} no tiene la variante '${variante}' de ${p.nombre}`);
        continue;
      }
      const lista = receta.ingredientes.map((l) => ings.get(v?.sustituye[l.ingrediente] ?? l.ingrediente));
      if (lista.some((i) => !i)) {
        errores.add(`${donde}: ${receta.nombre} usa un ingrediente que no existe en el catálogo`);
        continue;
      }
      const usados = lista as Ingrediente[];

      for (const a of new Set(p.alergias)) {
        if (!ALERGENOS.includes(a)) { errores.add(`${donde}: ${p.nombre} tiene un alérgeno desconocido '${a}'`); continue; }
        if (usados.some((i) => lleva(i, a))) {
          errores.add(`${donde}: ${receta.nombre} contiene o puede contener ${a} y ${p.nombre} tiene alergia`);
        }
      }
      for (const d of new Set(p.dietas)) {
        const regla = Object.hasOwn(DIETAS, d) ? DIETAS[d] : undefined; // hasOwn: que 'constructor' no cuele
        if (!regla) { errores.add(`${donde}: ${p.nombre} tiene una dieta desconocida '${d}'`); continue; }
        if (usados.some((i) => i.etiquetas.some((e) => regla.etiquetas.includes(e)) || regla.alergenos.some((a) => lleva(i, a)))) {
          errores.add(`${donde}: ${receta.nombre} no es compatible con la dieta ${d} de ${p.nombre}`);
        }
      }
      // Menores de 5 años, con o sin la dieta nino: riesgo de atragantamiento (una edad rara cuenta como menor).
      if (!(p.edad >= 5) && usados.some((i) => i.etiquetas.includes('fruto_seco_entero'))) {
        errores.add(`${donde}: ${receta.nombre} lleva frutos secos enteros y ${p.nombre} tiene menos de 5 años`);
      }
      for (const i of usados) {
        if (p.noMeGusta.includes(i.id)) errores.add(`${donde}: ${receta.nombre} lleva ${i.nombre}, que ${p.nombre} no quiere`);
      }
    }
  }
  return [...errores];
}
