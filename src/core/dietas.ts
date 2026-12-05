import { alergenosDeReceta, ingredientesDeReceta } from './alergenos';
import type { AlergenoId, Catalogo, DietaId, EtiquetaIng, Persona, Receta, Variante } from './types';

interface ReglaDieta { excluirEtiquetas: EtiquetaIng[]; excluirAlergenos: AlergenoId[]; avisos: string[] }

const VEGETARIANA: EtiquetaIng[] = ['carne', 'cerdo', 'pescado', 'marisco', 'gelatina'];

// Un alérgeno en excluirAlergenos excluye con cualquier nivel no nulo (peor caso, igual que una alergia).
export const REGLAS_DIETA: Record<DietaId, ReglaDieta> = {
  vegetariana: { excluirEtiquetas: VEGETARIANA, excluirAlergenos: [], avisos: [] },
  vegana: { excluirEtiquetas: [...VEGETARIANA, 'huevo', 'lacteo', 'miel', 'origen_animal'], excluirAlergenos: [], avisos: [] },
  pescetariana: { excluirEtiquetas: ['carne', 'cerdo', 'gelatina'], excluirAlergenos: [], avisos: [] },
  sin_gluten: {
    excluirEtiquetas: [], excluirAlergenos: ['gluten'],
    avisos: ['Comprueba que los productos indiquen «sin gluten» y cuidado con la contaminación cruzada.'],
  },
  sin_lactosa: { excluirEtiquetas: ['lactosa'], excluirAlergenos: [], avisos: [] },
  halal: { excluirEtiquetas: ['cerdo', 'alcohol', 'gelatina'], excluirAlergenos: [], avisos: ['Ingredientes compatibles, no certificado halal.'] },
  embarazo: {
    excluirEtiquetas: ['pescado_alto_mercurio', 'crudo_riesgo', 'alcohol'], excluirAlergenos: [],
    avisos: ['Información general (AESAN), no sustituye el consejo de tu matrona o médico.'],
  },
  // fruto_seco_entero se excluye a todo menor de 5 años, tenga o no esta dieta: vive en etiquetasExcluidas.
  nino: { excluirEtiquetas: ['alcohol'], excluirAlergenos: [], avisos: [] },
};

function etiquetasExcluidas(p: Persona): Set<EtiquetaIng> {
  const s = new Set<EtiquetaIng>();
  for (const d of p.dietas) REGLAS_DIETA[d].excluirEtiquetas.forEach((e) => s.add(e));
  if (!(p.edad >= 5)) s.add('fruto_seco_entero'); // riesgo de atragantamiento; una edad rara cuenta como menor
  return s;
}

function valeConVariante(r: Receta, p: Persona, cat: Catalogo, v?: Variante): boolean {
  const alergenos = alergenosDeReceta(r, cat, v);
  const prohibidos = new Set<AlergenoId>([...p.alergias, ...p.dietas.flatMap((d) => REGLAS_DIETA[d].excluirAlergenos)]);
  for (const a of prohibidos) if (alergenos[a] !== null) return false;
  const etiquetas = etiquetasExcluidas(p);
  return ingredientesDeReceta(r, cat, v).every(
    (i) => !i.etiquetas.some((e) => etiquetas.has(e)) && !p.noMeGusta.includes(i.id),
  );
}

/** 'base' si la receta vale tal cual; si no, la primera variante que vale; null si ninguna. */
export function varianteParaPersona(r: Receta, p: Persona, cat: Catalogo): Variante | 'base' | null {
  if (valeConVariante(r, p, cat)) return 'base';
  return (r.variantes ?? []).find((v) => valeConVariante(r, p, cat, v)) ?? null;
}

/** Nº de alérgenos de p.evitar presentes en la receta (cualquier nivel no nulo). */
export function penalizacionEvitar(r: Receta, p: Persona, cat: Catalogo): number {
  const alergenos = alergenosDeReceta(r, cat);
  return p.evitar.filter((a) => alergenos[a] !== null).length;
}
