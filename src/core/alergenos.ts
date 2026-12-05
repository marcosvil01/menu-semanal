import type { AlergenoId } from './types';

// Los 14 alérgenos de declaración obligatoria (Reglamento UE 1169/2011).
export const ALERGENOS: readonly AlergenoId[] = [
  'gluten', 'crustaceos', 'huevo', 'pescado', 'cacahuete', 'soja', 'leche',
  'frutos_cascara', 'apio', 'mostaza', 'sesamo', 'sulfitos', 'altramuz', 'moluscos',
];
