import type { AlergenoId, CategoriaPlato, Catalogo, EtiquetaIng, Franja, Ingrediente, Persona, PrecioLector, Producto, Receta } from '../../src/core/types';

/** Catálogo sintético reproducible (300 ingredientes, 150 recetas, precios de lector) para medir rendimiento: lo usan tests/core/rendimiento.test.ts y tests/e2e/rendimiento.spec.ts. */
// Generador pseudoaleatorio con semilla (mulberry32): el catálogo es siempre el mismo.
function semilla(s: number) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function catalogoSintetico(): { cat: Catalogo; lector: PrecioLector[] } {
  const rnd = semilla(2026);
  const entre = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const alergenosPosibles: AlergenoId[] = ['leche', 'gluten', 'huevo', 'cacahuete', 'pescado', 'soja'];
  const ingredientes: Ingrediente[] = Array.from({ length: 300 }, (_, i) => {
    const alergeno = i % 6 === 0 ? alergenosPosibles[(i / 6) % alergenosPosibles.length]! : undefined;
    const etiquetas: EtiquetaIng[] = i % 10 === 0 ? ['carne', 'origen_animal'] : [];
    return { id: `ing${i}`, nombre: `Ingrediente ${i}`, unidad: 'g', seccion: `sección ${i % 8}`,
      alergenos: alergeno ? { [alergeno]: 'contiene' } : {}, alergenosRevisado: true, etiquetas, ...(i % 3 === 0 ? { temporada: [11, 12, 1] } : {}) };
  });
  const categorias: CategoriaPlato[] = ['legumbre', 'pescado', 'carne', 'huevo', 'pasta_arroz', 'verdura', 'sopa'];
  const recetas: Receta[] = Array.from({ length: 150 }, (_, i) => {
    const desayuno = i < 25; // ~17 % desayunos
    const franjas: Franja[] = desayuno ? ['desayuno'] : ['comida', 'cena'];
    const ids = new Set<number>();
    while (ids.size < entre(4, 8)) ids.add(entre(0, 299));
    return { id: `rec${i}`, nombre: `Receta ${i}`, franjas, tiempoMin: entre(10, 80), categoria: desayuno ? 'desayuno' : categorias[i % categorias.length]!,
      ingredientes: [...ids].map((n) => ({ ingrediente: `ing${n}`, cantidadPorRacion: entre(20, 150), texto: `ingrediente ${n}` })),
      pasos: ['Cocinar.'], tanda: !desayuno && i % 4 === 0, congelable: false };
  });
  const lector: PrecioLector[] = [];
  const productos: Producto[] = ingredientes.flatMap((ing, i) =>
    (i % 2 === 0 ? [250, 500] : [500]).map((cantidad) => {
      const id = `carrefour-${ing.id}-${cantidad}`;
      lector.push({ producto: id, euros: Math.round((0.5 + rnd() * 4) * (cantidad / 500) * 100) / 100, fecha: '2026-12-01' });
      return { id, cadena: 'carrefour', ingrediente: ing.id, nombre: `${ing.nombre} ${cantidad}`, cantidad };
    }));
  return { cat: { ingredientes, recetas, productos }, lector };
}

export const persona = (id: string, edad: number, extra: Partial<Persona> = {}): Persona =>
  ({ id, nombre: id, edad, racion: edad < 14 ? 0.7 : 1, alergias: [], evitar: [], dietas: [], noMeGusta: [], ...extra });
