import type { AlergenoId, Cadena, CategoriaPlato, DietaId, Franja } from '../core';

export const ALERGENO_NOMBRE: Record<AlergenoId, string> = {
  gluten: 'Gluten', crustaceos: 'Crustáceos', huevo: 'Huevo', pescado: 'Pescado', cacahuete: 'Cacahuetes',
  soja: 'Soja', leche: 'Leche', frutos_cascara: 'Frutos de cáscara', apio: 'Apio', mostaza: 'Mostaza',
  sesamo: 'Sésamo', sulfitos: 'Sulfitos', altramuz: 'Altramuces', moluscos: 'Moluscos',
};

export const DIETA_NOMBRE: Record<DietaId, string> = {
  vegetariana: 'Vegetariana', vegana: 'Vegana', pescetariana: 'Pescetariana', sin_gluten: 'Sin gluten',
  sin_lactosa: 'Sin lactosa', halal: 'Halal', embarazo: 'Embarazo', nino: 'Niño o niña pequeña',
};

export const CADENA_NOMBRE: Record<Cadena, string> = {
  carrefour: 'Carrefour', aldi: 'Aldi', alcampo: 'Alcampo', mercadona: 'Mercadona', dia: 'Dia', lidl: 'Lidl', eroski: 'Eroski',
};

export const FRANJA_NOMBRE: Record<Franja, string> = { desayuno: 'Desayuno', comida: 'Comida', cena: 'Cena' };

export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] as const;

export const FRANJA_PLURAL: Record<Franja, string> = { desayuno: 'desayunos', comida: 'comidas', cena: 'cenas' };

export const CATEGORIA_NOMBRE: Record<CategoriaPlato, string> = {
  legumbre: 'Legumbre', pescado: 'Pescado', carne: 'Carne', huevo: 'Huevo', pasta_arroz: 'Pasta y arroz', verdura: 'Verdura', sopa: 'Sopa', desayuno: 'Desayuno',
};

/** "43,10 €": coma decimal y espacio normal (Intl metería un espacio duro). */
export const euros = (n: number): string => `${n.toFixed(2).replace('.', ',')} €`;
export const sinCentimos = (n: number): string => euros(n).replace(",00", "");

/** Repositorio público del proyecto: de aquí cuelgan los enlaces a la documentación. */
export const REPO_URL = 'https://github.com/marcosvil01/menu-semanal';
