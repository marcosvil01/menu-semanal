import { ALERGENOS } from './alergenos';
import type { Cadena, Catalogo, CategoriaPlato, EtiquetaIng, Franja, NivelAlergeno } from './types';

// Valores cerrados de los tipos, como Record para que el compilador avise si falta alguno.
const NIVELES: Record<NivelAlergeno, true> = { contiene: true, trazas: true, desconocido: true };
const ETIQUETAS: Record<EtiquetaIng, true> = {
  carne: true, cerdo: true, pescado: true, marisco: true, huevo: true, lacteo: true, lactosa: true, miel: true, gelatina: true,
  alcohol: true, origen_animal: true, pescado_alto_mercurio: true, crudo_riesgo: true, fruto_seco_entero: true,
};
const FRANJAS: Record<Franja, true> = { desayuno: true, comida: true, cena: true };
const CATEGORIAS: Record<CategoriaPlato, true> = {
  legumbre: true, pescado: true, carne: true, huevo: true, pasta_arroz: true, verdura: true, sopa: true, desayuno: true,
};
const CADENAS: Record<Cadena, true> = { carrefour: true, aldi: true, alcampo: true, mercadona: true, dia: true, lidl: true, eroski: true };
const es = (valores: object, x: unknown) => typeof x === 'string' && Object.hasOwn(valores, x);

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
    if (typeof i.alergenos !== 'object' || i.alergenos === null || Array.isArray(i.alergenos)) {
      errores.push(`ingrediente ${i.id}: alergenos debe ser un objeto`);
    } else {
      for (const [a, nivel] of Object.entries(i.alergenos)) {
        if (!(ALERGENOS as readonly string[]).includes(a)) errores.push(`ingrediente ${i.id}: alérgeno desconocido '${a}'`);
        else if (!es(NIVELES, nivel)) errores.push(`ingrediente ${i.id}: nivel '${nivel}' de ${a} no válido (contiene, trazas o desconocido)`);
      }
    }
    if (typeof i.alergenosRevisado !== 'boolean') errores.push(`ingrediente ${i.id}: alergenosRevisado debe ser true o false`);
    if (!Array.isArray(i.etiquetas)) errores.push(`ingrediente ${i.id}: etiquetas debe ser una lista`);
    else for (const e of i.etiquetas) if (!es(ETIQUETAS, e)) errores.push(`ingrediente ${i.id}: etiqueta desconocida '${e}'`);
  }

  for (const r of c.recetas) {
    if (r.franjas.length === 0) errores.push(`receta ${r.id}: sin franjas`);
    for (const f of r.franjas) if (!es(FRANJAS, f)) errores.push(`receta ${r.id}: franja desconocida '${f}'`);
    if (!es(CATEGORIAS, r.categoria)) errores.push(`receta ${r.id}: categoría desconocida '${r.categoria}'`);
    for (const l of r.ingredientes) {
      if (!ingredientes.has(l.ingrediente)) errores.push(`receta ${r.id}: ingrediente '${l.ingrediente}' no existe`);
      if (!(l.cantidadPorRacion > 0)) errores.push(`receta ${r.id}: cantidadPorRacion de '${l.ingrediente}' debe ser mayor que 0`);
    }
    const usados = new Set(r.ingredientes.map((l) => l.ingrediente));
    for (const v of r.variantes ?? []) {
      // 'base' es la palabra reservada para «sin variante» en el plan
      if (v.id === 'base') errores.push(`receta ${r.id}: una variante no puede llamarse 'base'`);
      for (const [original, nuevo] of Object.entries(v.sustituye)) {
        if (!usados.has(original)) errores.push(`receta ${r.id}: variante '${v.id}' sustituye '${original}' que la receta no usa`);
        if (!ingredientes.has(nuevo)) errores.push(`receta ${r.id}: variante '${v.id}' usa el ingrediente '${nuevo}', que no existe`);
      }
    }
  }

  for (const p of c.productos) {
    if (!es(CADENAS, p.cadena)) errores.push(`producto ${p.id}: cadena desconocida '${p.cadena}'`);
    if (!ingredientes.has(p.ingrediente)) errores.push(`producto ${p.id}: ingrediente '${p.ingrediente}' no existe`);
    if (!(p.cantidad > 0)) errores.push(`producto ${p.id}: cantidad debe ser mayor que 0`);
  }

  return errores;
}
