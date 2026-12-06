/** Tope de los archivos que se importan (copia de datos, precios): más grandes ni se leen. */
export const MAX_ARCHIVO = 5 * 1024 * 1024;
export const MSG_ARCHIVO_GRANDE = 'El archivo es demasiado grande.';
export const MSG_ARCHIVO_ILEGIBLE = 'No se ha podido leer el archivo.';

/** El texto del archivo elegido, o el motivo en español. Un archivo de más de `maxBytes` se rechaza antes de leerlo. Nunca lanza. */
export async function leerArchivo(archivo: File, maxBytes: number): Promise<{ texto: string } | { error: string }> {
  if (archivo.size > maxBytes) return { error: MSG_ARCHIVO_GRANDE };
  try { return { texto: await archivo.text() }; } catch { return { error: MSG_ARCHIVO_ILEGIBLE }; }
}
