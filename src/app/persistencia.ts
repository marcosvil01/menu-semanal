/**
 * Pide al navegador que no borre los datos del sitio (IndexedDB) si falta espacio; Safari, sin esto, los puede borrar tras días sin uso.
 * Sin interfaz y sin esperar: si el navegador no lo ofrece, lo deniega o falla, no pasa nada.
 */
export function pedirPersistencia(almacenamiento: Pick<StorageManager, 'persist'> | undefined = typeof navigator === 'undefined' ? undefined : navigator.storage): void {
  try {
    void Promise.resolve(almacenamiento?.persist?.()).catch(() => {});
  } catch { /* sin API o lanza al llamarla */ }
}
