import { beforeAll, describe, expect, it } from 'vitest';
import { generarSemana } from '../../src/core/generador';
import { recetasCandidatas, type EntradaGenerador } from '../../src/core/modelo';
import type {
  AlergenoId, CategoriaPlato, Catalogo, EtiquetaIng, Franja, Hueco, Ingrediente, Persona, PrecioLector, Producto, Receta,
} from '../../src/core/types';

// Generador pseudoaleatorio con semilla (mulberry32): el catálogo es siempre el mismo.
function semilla(s: number) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catalogoSintetico(): { cat: Catalogo; lector: PrecioLector[] } {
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

const persona = (id: string, edad: number, extra: Partial<Persona> = {}): Persona =>
  ({ id, nombre: id, edad, racion: edad < 14 ? 0.7 : 1, alergias: [], evitar: [], dietas: [], noMeGusta: [], ...extra });

describe('rendimiento', () => {
  const { cat, lector } = catalogoSintetico();
  const personas = [persona('a1', 40), persona('a2', 38), persona('n1', 8, { alergias: ['cacahuete'] }), persona('n2', 5)];
  const huecos: Hueco[] = ([0, 1, 2, 3, 4, 5, 6] as Hueco['dia'][]).flatMap((dia) =>
    (['desayuno', 'comida', 'cena'] as Franja[]).map((franja) => ({ dia, franja, comensales: personas.map((p) => p.id), tiempoMax: 90 })));
  const entrada: EntradaGenerador = {
    cat, personas, huecos, cadenas: ['carrefour'], presupuesto: null, despensa: {}, caducaPronto: [], mes: 12, lector, usuario: [], hoy: '2026-12-05',
  };

  beforeAll(async () => { await generarSemana(entrada); }); // carga highs antes de medir

  it('tope de candidatas: ~40 por hueco, y las más baratas de cada categoría aunque una categoría sea carísima', () => {
    const c = recetasCandidatas(entrada);
    expect(Math.max(...c.map((x) => x.length))).toBeLessThanOrEqual(42); // 40, o 6 por cada una de las 7 categorías de comida/cena
    // Todas las recetas de pescado pasan a costar mucho más que cualquier otra: sin el mínimo por categoría no entraría ninguna.
    const caro: Ingrediente = { id: 'caro', nombre: 'Caro', unidad: 'g', seccion: 'x', alergenos: {}, alergenosRevisado: true, etiquetas: [] };
    const recetas = cat.recetas.map((r) => (r.categoria === 'pescado'
      ? { ...r, ingredientes: [{ ingrediente: 'caro', cantidadPorRacion: 100, texto: 'caro' }] } : r));
    const productos = [...cat.productos, { id: 'carrefour-caro-500', cadena: 'carrefour' as const, ingrediente: 'caro', nombre: 'Caro', cantidad: 500 }];
    const e = { ...entrada, cat: { ingredientes: [...cat.ingredientes, caro], recetas, productos },
      lector: [...lector, { producto: 'carrefour-caro-500', euros: 500, fecha: '2026-12-01' }] };
    const pescado = recetasCandidatas(e)[1]!.filter((r) => r.categoria === 'pescado'); // hueco 1 = lunes, comida
    expect(pescado).toHaveLength(6);
  });

  it('150 recetas, 21 huecos, 4 personas, 1 cadena: menos de 2 s', { timeout: 30_000 }, async () => {
    // Mínimo de 3 ejecuciones: un tirón puntual de la máquina no debe tumbar el test.
    // Se mide tiempo de CPU del proceso, no de reloj: si otra tarea ocupa los núcleos, el reloj cuenta la espera y la CPU no (el generador es de un solo hilo).
    const tiempos: number[] = [];
    for (let i = 0; i < 3; i++) {
      const c0 = process.cpuUsage();
      const r = await generarSemana(entrada);
      const c = process.cpuUsage(c0);
      tiempos.push((c.user + c.system) / 1000);
      expect(r.ok && r.comidas.length).toBe(21);
    }
    expect(Math.min(...tiempos)).toBeLessThan(2000);
  });
});
