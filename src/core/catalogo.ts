import type { Catalogo } from './types';

/** Comprueba la coherencia interna del catálogo. Devuelve los errores en español; vacía si todo está bien. */
export function validarCatalogo(c: Catalogo): string[] {
  const errores: string[] = [];
  const ingredientes = new Set(c.ingredientes.map((i) => i.id));

  const duplicados = (tipo: string, ids: string[]) => {
    const vistos = new Set<string>();
    for (const id of ids) {
      if (vistos.has(id)) errores.push(`${tipo} '${id}': id duplicado`);
      vistos.add(id);
    }
  };
  duplicados('ingrediente', c.ingredientes.map((i) => i.id));
  duplicados('receta', c.recetas.map((r) => r.id));
  duplicados('producto', c.productos.map((p) => p.id));

  for (const i of c.ingredientes) {
    for (const mes of i.temporada ?? []) {
      if (!Number.isInteger(mes) || mes < 1 || mes > 12) errores.push(`ingrediente ${i.id}: mes de temporada ${mes} fuera de 1-12`);
    }
  }

  for (const r of c.recetas) {
    if (r.franjas.length === 0) errores.push(`receta ${r.id}: sin franjas`);
    for (const l of r.ingredientes) {
      if (!ingredientes.has(l.ingrediente)) errores.push(`receta ${r.id}: ingrediente '${l.ingrediente}' no existe`);
      if (!(l.cantidadPorRacion > 0)) errores.push(`receta ${r.id}: cantidadPorRacion de '${l.ingrediente}' debe ser mayor que 0`);
    }
    const usados = new Set(r.ingredientes.map((l) => l.ingrediente));
    for (const v of r.variantes ?? []) {
      for (const [original, nuevo] of Object.entries(v.sustituye)) {
        if (!usados.has(original)) errores.push(`receta ${r.id}: variante '${v.id}' sustituye '${original}' que la receta no usa`);
        if (!ingredientes.has(nuevo)) errores.push(`receta ${r.id}: variante '${v.id}' usa el ingrediente '${nuevo}', que no existe`);
      }
    }
  }

  for (const p of c.productos) {
    if (!ingredientes.has(p.ingrediente)) errores.push(`producto ${p.id}: ingrediente '${p.ingrediente}' no existe`);
    if (!(p.cantidad > 0)) errores.push(`producto ${p.id}: cantidad debe ser mayor que 0`);
  }

  return errores;
}
