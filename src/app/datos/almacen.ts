import { del, get, set } from 'idb-keyval';
import type { EstadoApp } from './estado';

export interface Almacen { leer(): Promise<unknown>; escribir(v: EstadoApp): Promise<void>; borrar(): Promise<void> }

const CLAVE = 'estado-v1';

export function almacenNavegador(): Almacen {
  return { leer: () => get(CLAVE), escribir: (v) => set(CLAVE, v), borrar: () => del(CLAVE) };
}
