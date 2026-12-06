/** Sin tildes, sin espacios en los extremos y en minúsculas: para casar lo escrito con el nombre de un ingrediente. */
export const normalizar = (s: string): string => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();

/** "1,5": coma decimal y como mucho dos decimales. */
export const num = (n: number): string => String(Math.round(n * 100) / 100).replace('.', ',');

/** La primera letra en minúscula: "Lunes" pasa a "lunes". */
export const minuscula = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
