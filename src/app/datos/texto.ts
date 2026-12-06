/** Sin tildes, sin espacios en los extremos y en minúsculas: para casar lo escrito con el nombre de un ingrediente. */
export const normalizar = (s: string): string => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
