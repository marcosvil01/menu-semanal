import { describe, expect, it } from 'vitest';
import { ALERGENOS } from '../../src/core/alergenos';
import { validarCatalogo } from '../../src/core/catalogo';
import type { Catalogo } from '../../src/core/types';
import { catalogo } from '../fixtures/catalogo';
import { precios } from '../fixtures/precios';

const roto = (mutar: (c: Catalogo) => void): string[] => {
  const c = structuredClone(catalogo);
  mutar(c);
  return validarCatalogo(c);
};
const receta = (c: Catalogo, id: string) => c.recetas.find((r) => r.id === id)!;

describe('ALERGENOS', () => {
  it('son los 14 del Reglamento UE 1169/2011, en orden', () => {
    expect(ALERGENOS).toEqual([
      'gluten', 'crustaceos', 'huevo', 'pescado', 'cacahuete', 'soja', 'leche',
      'frutos_cascara', 'apio', 'mostaza', 'sesamo', 'sulfitos', 'altramuz', 'moluscos',
    ]);
  });
});

describe('validarCatalogo', () => {
  it('el fixture es válido', () => {
    expect(validarCatalogo(catalogo)).toEqual([]);
  });

  it('ingrediente inexistente en una receta', () => {
    expect(roto((c) => { receta(c, 'tortilla_patatas').ingredientes[0].ingrediente = 'huevoo'; })).toEqual([
      "receta tortilla_patatas: ingrediente 'huevoo' no existe",
    ]);
  });

  it('cantidadPorRacion <= 0', () => {
    expect(roto((c) => { receta(c, 'tortilla_patatas').ingredientes[0].cantidadPorRacion = 0; })).toEqual([
      "receta tortilla_patatas: cantidadPorRacion de 'huevo' debe ser mayor que 0",
    ]);
  });

  it('producto con cantidad <= 0', () => {
    expect(roto((c) => { c.productos[0].cantidad = -1; })).toEqual([
      `producto ${catalogo.productos[0].id}: cantidad debe ser mayor que 0`,
    ]);
  });

  it('producto de un ingrediente inexistente', () => {
    expect(roto((c) => { c.productos[0].ingrediente = 'nada'; })).toEqual([
      `producto ${catalogo.productos[0].id}: ingrediente 'nada' no existe`,
    ]);
  });

  it('variante que sustituye un ingrediente que la receta no usa', () => {
    expect(roto((c) => { receta(c, 'macarrones_tomate').variantes![0].sustituye = { arroz: 'pasta_sin_gluten' }; })).toEqual([
      "receta macarrones_tomate: variante 'sin_gluten' sustituye 'arroz' que la receta no usa",
    ]);
  });

  it('variante que sustituye por un ingrediente inexistente', () => {
    expect(roto((c) => { receta(c, 'macarrones_tomate').variantes![0].sustituye = { pasta: 'pastaa' }; })).toEqual([
      "receta macarrones_tomate: variante 'sin_gluten' usa el ingrediente 'pastaa', que no existe",
    ]);
  });

  it('ids duplicados', () => {
    expect(roto((c) => { c.ingredientes.push({ ...c.ingredientes[0] }); })).toEqual([
      `ingrediente '${catalogo.ingredientes[0].id}': id duplicado`,
    ]);
    expect(roto((c) => { c.recetas.push({ ...c.recetas[0] }); })).toEqual([
      `receta '${catalogo.recetas[0].id}': id duplicado`,
    ]);
    expect(roto((c) => { c.productos.push({ ...c.productos[0] }); })).toEqual([
      `producto '${catalogo.productos[0].id}': id duplicado`,
    ]);
  });

  it('receta sin franjas', () => {
    expect(roto((c) => { receta(c, 'tortilla_patatas').franjas = []; })).toEqual([
      'receta tortilla_patatas: sin franjas',
    ]);
  });

  it('mes de temporada fuera de 1-12', () => {
    expect(roto((c) => { c.ingredientes.find((i) => i.id === 'tomate')!.temporada = [6, 13]; })).toEqual([
      "ingrediente tomate: mes de temporada 13 fuera de 1-12",
    ]);
  });

  // Erratas en los valores cerrados: el resto del núcleo confía en ellos (un alérgeno mal escrito no se comprobaría nunca).
  const tomate = (c: Catalogo) => c.ingredientes.find((i) => i.id === 'tomate')!;
  it('alérgeno desconocido', () => {
    expect(roto((c) => { tomate(c).alergenos = { glutten: 'contiene' } as never; })).toEqual([
      "ingrediente tomate: alérgeno desconocido 'glutten'",
    ]);
  });

  it('nivel de alérgeno no válido', () => {
    expect(roto((c) => { tomate(c).alergenos = { gluten: 'contine' } as never; })).toEqual([
      "ingrediente tomate: nivel 'contine' de gluten no válido (contiene, trazas o desconocido)",
    ]);
  });

  it('alergenos que no es un objeto', () => {
    expect(roto((c) => { delete (tomate(c) as Partial<Catalogo['ingredientes'][0]>).alergenos; })).toEqual([
      'ingrediente tomate: alergenos debe ser un objeto',
    ]);
  });

  it('etiqueta desconocida', () => {
    expect(roto((c) => { tomate(c).etiquetas = ['carnee' as never]; })).toEqual([
      "ingrediente tomate: etiqueta desconocida 'carnee'",
    ]);
  });

  it('alergenosRevisado que no es booleano', () => {
    expect(roto((c) => { tomate(c).alergenosRevisado = 'si' as never; })).toEqual([
      'ingrediente tomate: alergenosRevisado debe ser true o false',
    ]);
  });

  it('franja desconocida', () => {
    expect(roto((c) => { receta(c, 'tortilla_patatas').franjas = ['comida', 'almuerzo' as never]; })).toEqual([
      "receta tortilla_patatas: franja desconocida 'almuerzo'",
    ]);
  });

  it('categoría desconocida', () => {
    expect(roto((c) => { receta(c, 'tortilla_patatas').categoria = 'postre' as never; })).toEqual([
      "receta tortilla_patatas: categoría desconocida 'postre'",
    ]);
  });

  it("variante llamada 'base'", () => {
    expect(roto((c) => { receta(c, 'macarrones_tomate').variantes![0].id = 'base'; })).toEqual([
      "receta macarrones_tomate: una variante no puede llamarse 'base'",
    ]);
  });

  it('cadena desconocida', () => {
    expect(roto((c) => { c.productos[0].cadena = 'mercadonaa' as never; })).toEqual([
      `producto ${catalogo.productos[0].id}: cadena desconocida 'mercadonaa'`,
    ]);
  });
});

// Garantías del fixture, del que dependen los tests de las demás tareas.
describe('fixture', () => {
  const ing = (id: string) => catalogo.ingredientes.find((i) => i.id === id)!;
  const platos = catalogo.recetas.filter((r) => r.franjas.some((f) => f !== 'desayuno'));

  it('tiene 8 desayunos y exactamente 2 aptos para vegana + sin gluten + alergia a frutos de cáscara', () => {
    const desayunos = catalogo.recetas.filter((r) => r.franjas.includes('desayuno'));
    expect(desayunos).toHaveLength(8);
    const aptos = desayunos.filter((r) =>
      r.ingredientes.every(({ ingrediente }) => {
        const i = ing(ingrediente);
        return i.alergenosRevisado && !i.etiquetas.includes('origen_animal') && !i.alergenos.gluten && !i.alergenos.frutos_cascara;
      }));
    expect(aptos).toHaveLength(2);
  });

  it('tiene suficientes platos, legumbres, pescados y tandas', () => {
    expect(platos.filter((r) => r.tiempoMin <= 60).length).toBeGreaterThanOrEqual(14);
    expect(platos.filter((r) => r.categoria === 'legumbre').length).toBeGreaterThanOrEqual(3);
    expect(platos.filter((r) => r.categoria === 'pescado').length).toBeGreaterThanOrEqual(3);
    expect(catalogo.recetas.filter((r) => r.tanda)).toHaveLength(2);
    expect(receta(catalogo, 'lentejas_verduras').ingredientes.find((l) => l.ingrediente === 'lentejas')!.cantidadPorRacion).toBe(200);
  });

  it('productos: sin mercadona, y aldi más barato que carrefour y alcampo', () => {
    expect(catalogo.productos.some((p) => p.cadena === 'mercadona')).toBe(false);
    const total = (cadena: string) => catalogo.productos.filter((p) => p.cadena === cadena)
      .reduce((s, p) => s + precios.find((x) => x.producto === p.id)!.euros / p.cantidad, 0);
    expect(total('aldi')).toBeLessThan(total('carrefour'));
    expect(total('aldi')).toBeLessThan(total('alcampo'));
  });

  it('precios: todos de 2026-12-01 salvo uno de 2026-11-01, y todos apuntan a un producto', () => {
    expect(precios.filter((p) => p.fecha === '2026-11-01')).toHaveLength(1);
    expect(precios.every((p) => p.fecha === '2026-12-01' || p.fecha === '2026-11-01')).toBe(true);
    const ids = new Set(catalogo.productos.map((p) => p.id));
    expect(precios.every((p) => ids.has(p.producto))).toBe(true);
  });
});
