// Catálogo de prueba: cocina casera española, cantidades por ración en g / ml / ud.
// Lo usan los tests de todas las tareas del núcleo: no cambies ids ni cantidades sin revisarlos.
import type {
  Cadena, CategoriaPlato, Catalogo, Franja, Ingrediente, LineaReceta, Producto, Receta, Variante,
} from '../../src/core/types';

const ing = (
  id: string, nombre: string, unidad: Ingrediente['unidad'], seccion: string, extra: Partial<Ingrediente> = {},
): Ingrediente => ({ id, nombre, unidad, seccion, alergenos: {}, alergenosRevisado: true, etiquetas: [], ...extra });

const VERD = 'frutas y verduras', DESP = 'despensa', LEG = 'legumbres, arroz y pasta', PAN = 'panadería';
const CARNE = 'carne y charcutería', PESC = 'pescado y marisco', LAC = 'lácteos y huevos';

const ingredientes: Ingrediente[] = [
  ing('sal', 'Sal', 'g', DESP, { basico: true }),
  ing('aceite_oliva', 'Aceite de oliva', 'ml', DESP, { basico: true }),
  ing('ajo', 'Ajo', 'g', VERD, { basico: true }),
  ing('cebolla', 'Cebolla', 'g', VERD),
  ing('tomate', 'Tomate', 'g', VERD, { temporada: [6, 7, 8, 9] }),
  ing('patata', 'Patata', 'g', VERD),
  ing('zanahoria', 'Zanahoria', 'g', VERD),
  ing('pimiento', 'Pimiento', 'g', VERD, { temporada: [5, 6, 7, 8, 9, 10] }),
  ing('calabacin', 'Calabacín', 'g', VERD, { temporada: [5, 6, 7, 8, 9] }),
  ing('espinacas', 'Espinacas', 'g', VERD, { temporada: [10, 11, 12, 1, 2, 3, 4] }),
  ing('lechuga', 'Lechuga', 'g', VERD),
  ing('platano', 'Plátano', 'g', VERD),
  ing('manzana', 'Manzana', 'g', VERD, { temporada: [9, 10, 11, 12, 1, 2] }),
  ing('naranja', 'Naranja', 'g', VERD, { temporada: [11, 12, 1, 2, 3] }),
  ing('lentejas', 'Lentejas', 'g', LEG),
  ing('garbanzos', 'Garbanzos', 'g', LEG),
  ing('alubias', 'Alubias blancas', 'g', LEG),
  ing('arroz', 'Arroz', 'g', LEG),
  ing('pasta', 'Pasta', 'g', LEG, { alergenos: { gluten: 'contiene' } }),
  ing('pasta_sin_gluten', 'Pasta sin gluten', 'g', LEG),
  ing('pan', 'Pan', 'g', PAN, { alergenos: { gluten: 'contiene', sesamo: 'trazas' } }),
  ing('pan_sin_gluten', 'Pan sin gluten', 'g', PAN),
  ing('copos_avena', 'Copos de avena', 'g', LEG, { alergenos: { gluten: 'contiene' } }),
  ing('huevo', 'Huevo', 'ud', LAC, { alergenos: { huevo: 'contiene' }, etiquetas: ['huevo', 'origen_animal'] }),
  ing('leche', 'Leche', 'ml', LAC, { alergenos: { leche: 'contiene' }, etiquetas: ['lacteo', 'lactosa', 'origen_animal'] }),
  ing('yogur', 'Yogur natural', 'g', LAC, { alergenos: { leche: 'contiene' }, etiquetas: ['lacteo', 'lactosa', 'origen_animal'] }),
  ing('queso', 'Queso tierno', 'g', LAC, { alergenos: { leche: 'contiene' }, etiquetas: ['lacteo', 'lactosa', 'origen_animal'] }),
  ing('pollo', 'Pollo', 'g', CARNE, { etiquetas: ['carne', 'origen_animal'] }),
  ing('ternera', 'Ternera', 'g', CARNE, { etiquetas: ['carne', 'origen_animal'] }),
  ing('jamon_serrano', 'Jamón serrano', 'g', CARNE, { etiquetas: ['carne', 'cerdo', 'origen_animal', 'crudo_riesgo'] }),
  ing('chorizo', 'Chorizo', 'g', CARNE, { etiquetas: ['carne', 'cerdo', 'origen_animal'] }), // sin producto ni precio
  ing('merluza', 'Merluza', 'g', PESC, { alergenos: { pescado: 'contiene' }, etiquetas: ['pescado', 'origen_animal'] }),
  ing('salmon', 'Salmón', 'g', PESC, { alergenos: { pescado: 'contiene' }, etiquetas: ['pescado', 'origen_animal'] }),
  ing('atun_lata', 'Atún en lata', 'g', PESC, {
    alergenos: { pescado: 'contiene' }, etiquetas: ['pescado', 'origen_animal', 'pescado_alto_mercurio'],
  }),
  ing('gambas', 'Gambas', 'g', PESC, { // solo precio orientativo, sin producto
    alergenos: { crustaceos: 'contiene' }, etiquetas: ['marisco', 'origen_animal'],
    precioOrientativo: { euros: 6.5, cantidad: 250, fecha: '2026-12-01' },
  }),
  ing('miel', 'Miel', 'g', DESP, { etiquetas: ['miel', 'origen_animal'] }),
  ing('nueces', 'Nueces', 'g', DESP, { alergenos: { frutos_cascara: 'contiene' }, etiquetas: ['fruto_seco_entero'] }),
  ing('chocolate_negro', 'Chocolate negro', 'g', DESP, {
    alergenos: { soja: 'contiene', frutos_cascara: 'trazas', leche: 'trazas' },
  }),
  // Sin revisar: el motor lo trata con los 14 alérgenos en 'desconocido' (los caldos suelen llevar apio).
  ing('caldo_verduras', 'Caldo de verduras', 'ml', DESP, { alergenosRevisado: false }),
  ing('vino_blanco', 'Vino blanco', 'ml', DESP, { alergenos: { sulfitos: 'contiene' }, etiquetas: ['alcohol'] }), // sin producto ni precio
];

const l = (ingrediente: string, cantidadPorRacion: number, texto: string, opcional?: boolean): LineaReceta =>
  opcional ? { ingrediente, cantidadPorRacion, texto, opcional } : { ingrediente, cantidadPorRacion, texto };

const rec = (
  id: string, nombre: string, franjas: Franja[], tiempoMin: number, categoria: CategoriaPlato,
  lineas: LineaReceta[], pasos: string[], extra: { tanda?: boolean; congelable?: boolean; variantes?: Variante[] } = {},
): Receta => ({
  id, nombre, franjas, tiempoMin, categoria, ingredientes: lineas, pasos,
  tanda: extra.tanda ?? false, congelable: extra.congelable ?? false,
  ...(extra.variantes ? { variantes: extra.variantes } : {}),
});

const CC: Franja[] = ['comida', 'cena'];
const D: Franja[] = ['desayuno'];

const recetas: Receta[] = [
  // --- 8 desayunos (solo tostada_sg_tomate y macedonia valen para vegana + sin gluten + alergia a frutos de cáscara)
  rec('yogur_miel', 'Yogur con miel', D, 5, 'desayuno',
    [l('yogur', 125, '1 yogur natural'), l('miel', 10, '1 cucharada de miel')],
    ['Poner el yogur en un bol.', 'Añadir la miel por encima.']),
  rec('tostada_tomate', 'Tostada con tomate y aceite', D, 5, 'desayuno',
    [l('pan', 60, '2 rebanadas de pan'), l('tomate', 60, '½ tomate rallado'), l('aceite_oliva', 8, '1 chorrito de aceite'), l('sal', 1, 'sal')],
    ['Tostar el pan.', 'Untar el tomate rallado y aliñar con aceite y sal.']),
  rec('avena_leche_platano', 'Avena con leche y plátano', D, 8, 'desayuno',
    [l('copos_avena', 40, '4 cucharadas de copos de avena'), l('leche', 200, '1 vaso de leche'), l('platano', 100, '1 plátano')],
    ['Calentar la leche con la avena unos 5 minutos.', 'Servir con el plátano troceado.']),
  rec('tostada_jamon', 'Tostada con jamón', D, 5, 'desayuno',
    [l('pan', 60, '2 rebanadas de pan'), l('jamon_serrano', 30, '2 lonchas de jamón'), l('aceite_oliva', 5, '1 chorrito de aceite')],
    ['Tostar el pan y aliñar con aceite.', 'Colocar el jamón encima.']),
  rec('tostada_chocolate', 'Tostada con chocolate', D, 5, 'desayuno',
    [l('pan', 50, '2 rebanadas de pan'), l('chocolate_negro', 20, '2 onzas de chocolate negro')],
    ['Tostar el pan.', 'Poner el chocolate encima y dejar que se funda.']),
  rec('fruta_nueces', 'Bol de fruta con nueces', D, 8, 'desayuno',
    [l('platano', 100, '1 plátano'), l('manzana', 120, '1 manzana'), l('nueces', 20, '4 nueces')],
    ['Trocear la fruta.', 'Añadir las nueces picadas.']),
  rec('tostada_sg_tomate', 'Tostada sin gluten con tomate', D, 5, 'desayuno',
    [l('pan_sin_gluten', 60, '2 rebanadas de pan sin gluten'), l('tomate', 60, '½ tomate rallado'), l('aceite_oliva', 8, '1 chorrito de aceite'), l('sal', 1, 'sal')],
    ['Tostar el pan sin gluten.', 'Untar el tomate rallado y aliñar con aceite y sal.']),
  rec('macedonia', 'Macedonia de fruta', D, 8, 'desayuno',
    [l('manzana', 120, '1 manzana'), l('naranja', 150, '1 naranja'), l('platano', 80, '1 plátano pequeño')],
    ['Pelar y trocear la fruta.', 'Mezclar con el zumo de la naranja.']),

  // --- Legumbres
  rec('lentejas_verduras', 'Lentejas con verduras', ['comida'], 45, 'legumbre',
    [l('lentejas', 200, '200 g de lentejas'), l('zanahoria', 60, '1 zanahoria'), l('cebolla', 40, '½ cebolla'),
      l('ajo', 5, '1 diente de ajo'), l('tomate', 50, '½ tomate'), l('aceite_oliva', 10, '1 cucharada de aceite'), l('sal', 2, 'sal')],
    ['Sofreír la cebolla, el ajo y la zanahoria.', 'Añadir el tomate, las lentejas y agua; cocer 30 minutos.', 'Rectificar de sal.'],
    { tanda: true, congelable: true }),
  rec('garbanzos_espinacas', 'Garbanzos con espinacas', CC, 35, 'legumbre',
    [l('garbanzos', 80, '80 g de garbanzos cocidos o de bote'), l('espinacas', 150, '1 puñado grande de espinacas'),
      l('ajo', 3, '1 diente de ajo'), l('cebolla', 30, '¼ de cebolla'), l('aceite_oliva', 10, '1 cucharada de aceite')],
    ['Sofreír el ajo y la cebolla.', 'Añadir las espinacas y los garbanzos y cocinar 10 minutos.'],
    { congelable: true }),
  rec('ensalada_garbanzos', 'Ensalada de garbanzos', CC, 15, 'legumbre',
    [l('garbanzos', 70, '70 g de garbanzos cocidos'), l('tomate', 100, '1 tomate'), l('pimiento', 40, '¼ de pimiento'),
      l('cebolla', 20, '¼ de cebolla'), l('aceite_oliva', 8, 'aceite'), l('sal', 1, 'sal')],
    ['Cortar las verduras en dados.', 'Mezclar con los garbanzos y aliñar.']),
  rec('alubias_chorizo', 'Alubias con chorizo', ['comida'], 50, 'legumbre',
    [l('alubias', 80, '80 g de alubias'), l('chorizo', 40, '1 trozo de chorizo'), l('cebolla', 30, '¼ de cebolla'),
      l('pimiento', 40, '¼ de pimiento'), l('aceite_oliva', 8, 'aceite')],
    ['Sofreír la cebolla y el pimiento.', 'Añadir las alubias, el chorizo y agua; cocer 40 minutos.'],
    { congelable: true }),

  // --- Pescado
  rec('merluza_horno', 'Merluza al horno con patatas', CC, 35, 'pescado',
    [l('merluza', 150, '1 lomo de merluza'), l('patata', 150, '1 patata'), l('cebolla', 30, '¼ de cebolla'),
      l('ajo', 3, '1 diente de ajo'), l('aceite_oliva', 10, 'aceite')],
    ['Hornear las patatas y la cebolla en rodajas 20 minutos.', 'Colocar la merluza encima y hornear 12 minutos más.']),
  rec('salmon_calabacin', 'Salmón a la plancha con calabacín', CC, 20, 'pescado',
    [l('salmon', 140, '1 lomo de salmón'), l('calabacin', 150, '½ calabacín'), l('aceite_oliva', 8, 'aceite'), l('sal', 1, 'sal')],
    ['Hacer el calabacín a la plancha.', 'Hacer el salmón 3 minutos por cada lado.']),
  rec('ensalada_atun', 'Ensalada de atún', CC, 10, 'pescado',
    [l('atun_lata', 60, '1 lata pequeña de atún'), l('lechuga', 80, 'lechuga'), l('tomate', 100, '1 tomate'),
      l('cebolla', 20, '¼ de cebolla'), l('aceite_oliva', 8, 'aceite')],
    ['Trocear la lechuga, el tomate y la cebolla.', 'Añadir el atún escurrido y aliñar.']),

  // --- Carne
  rec('pollo_horno', 'Pollo al horno con patatas', CC, 55, 'carne',
    [l('pollo', 180, '1 muslo grande de pollo'), l('patata', 150, '1 patata'), l('cebolla', 40, '½ cebolla'),
      l('ajo', 4, '1 diente de ajo'), l('vino_blanco', 30, '1 chorrito de vino blanco'), l('aceite_oliva', 8, 'aceite')],
    ['Poner todo en una bandeja con el vino y el aceite.', 'Hornear 45 minutos a 190 grados.']),
  rec('pollo_plancha_ensalada', 'Pollo a la plancha con ensalada', CC, 20, 'carne',
    [l('pollo', 150, '1 filete de pechuga'), l('lechuga', 80, 'lechuga'), l('tomate', 80, '1 tomate pequeño'), l('aceite_oliva', 8, 'aceite')],
    ['Hacer la pechuga a la plancha.', 'Servir con la ensalada aliñada.']),
  rec('estofado_ternera', 'Estofado de ternera', ['comida'], 90, 'carne',
    [l('ternera', 150, '150 g de ternera en dados'), l('patata', 150, '1 patata'), l('zanahoria', 80, '1 zanahoria'),
      l('cebolla', 40, '½ cebolla'), l('ajo', 4, '1 diente de ajo'), l('aceite_oliva', 10, 'aceite')],
    ['Sellar la carne y retirarla.', 'Sofreír las verduras, volver a poner la carne y cubrir con agua.', 'Cocer a fuego lento 70 minutos.'],
    { tanda: true, congelable: true }),

  // --- Huevo
  rec('tortilla_patatas', 'Tortilla de patatas', CC, 30, 'huevo',
    [l('huevo', 2, '2 huevos'), l('patata', 150, '1 patata'), l('cebolla', 40, '½ cebolla'),
      l('aceite_oliva', 20, 'aceite para pochar'), l('sal', 2, 'sal')],
    ['Pochar la patata y la cebolla en aceite.', 'Mezclar con los huevos batidos.', 'Cuajar la tortilla por ambos lados.']),
  rec('revuelto_espinacas', 'Revuelto de espinacas', CC, 15, 'huevo',
    [l('huevo', 2, '2 huevos'), l('espinacas', 150, '1 puñado grande de espinacas'), l('ajo', 3, '1 diente de ajo'), l('aceite_oliva', 8, 'aceite')],
    ['Saltear el ajo y las espinacas.', 'Añadir los huevos y remover hasta que cuajen.']),
  rec('pisto_huevo', 'Pisto con huevo', CC, 35, 'verdura',
    [l('calabacin', 120, '½ calabacín'), l('pimiento', 80, '½ pimiento'), l('tomate', 120, '1 tomate'),
      l('cebolla', 40, '½ cebolla'), l('huevo', 1, '1 huevo'), l('aceite_oliva', 10, 'aceite')],
    ['Sofreír la cebolla, el pimiento y el calabacín.', 'Añadir el tomate y cocinar 20 minutos.', 'Servir con el huevo frito encima.']),

  // --- Pasta y arroz
  rec('macarrones_tomate', 'Macarrones con tomate', CC, 20, 'pasta_arroz',
    [l('pasta', 90, '90 g de macarrones'), l('tomate', 150, '1 tomate grande'), l('cebolla', 30, '¼ de cebolla'),
      l('queso', 20, 'queso rallado', true), l('aceite_oliva', 8, 'aceite')],
    ['Cocer la pasta.', 'Hacer un sofrito de cebolla y tomate.', 'Mezclar y espolvorear el queso.'],
    { variantes: [{ id: 'sin_gluten', nombre: 'Sin gluten', sustituye: { pasta: 'pasta_sin_gluten' } }] }),
  rec('pasta_atun', 'Pasta con atún', CC, 20, 'pasta_arroz',
    [l('pasta', 90, '90 g de pasta'), l('atun_lata', 50, '1 lata pequeña de atún'), l('tomate', 100, '1 tomate'),
      l('cebolla', 20, '¼ de cebolla'), l('aceite_oliva', 5, 'aceite')],
    ['Cocer la pasta.', 'Sofreír la cebolla y el tomate y añadir el atún.', 'Mezclar con la pasta.']),
  rec('arroz_verduras', 'Arroz con verduras', CC, 30, 'pasta_arroz',
    [l('arroz', 80, '80 g de arroz'), l('pimiento', 50, '¼ de pimiento'), l('calabacin', 80, '¼ de calabacín'),
      l('cebolla', 30, '¼ de cebolla'), l('ajo', 3, '1 diente de ajo'), l('aceite_oliva', 10, 'aceite')],
    ['Sofreír las verduras.', 'Añadir el arroz y el doble de agua.', 'Cocer 18 minutos.']),
  rec('arroz_gambas', 'Arroz con gambas', CC, 30, 'pasta_arroz',
    [l('arroz', 80, '80 g de arroz'), l('gambas', 100, '100 g de gambas peladas'), l('tomate', 80, '1 tomate pequeño'),
      l('pimiento', 40, '¼ de pimiento'), l('ajo', 3, '1 diente de ajo'), l('aceite_oliva', 10, 'aceite')],
    ['Sofreír el ajo, el pimiento y el tomate.', 'Añadir el arroz, las gambas y el doble de agua.', 'Cocer 18 minutos.']),

  // --- Verdura y ensaladas
  rec('ensalada_nueces_queso', 'Ensalada con nueces y queso', CC, 10, 'verdura',
    [l('lechuga', 80, 'lechuga'), l('nueces', 20, '4 nueces'), l('queso', 30, '30 g de queso'), l('manzana', 60, '½ manzana'), l('aceite_oliva', 8, 'aceite')],
    ['Trocear la lechuga, el queso y la manzana.', 'Añadir las nueces y aliñar.']),
  rec('ensalada_mixta', 'Ensalada mixta', CC, 10, 'verdura',
    [l('lechuga', 80, 'lechuga'), l('tomate', 100, '1 tomate'), l('cebolla', 20, '¼ de cebolla'), l('pimiento', 40, '¼ de pimiento'), l('aceite_oliva', 8, 'aceite')],
    ['Trocear todo.', 'Aliñar con aceite.']),

  // --- Sopas y cremas
  rec('crema_calabacin', 'Crema de calabacín', CC, 25, 'sopa',
    [l('calabacin', 250, '1 calabacín'), l('patata', 80, '½ patata'), l('cebolla', 40, '½ cebolla'), l('aceite_oliva', 8, 'aceite')],
    ['Rehogar la cebolla.', 'Añadir el calabacín, la patata y agua; cocer 15 minutos.', 'Triturar.'],
    { congelable: true }),
  rec('gazpacho', 'Gazpacho', CC, 10, 'sopa',
    [l('tomate', 300, '3 tomates maduros'), l('pimiento', 50, '¼ de pimiento'), l('ajo', 2, '½ diente de ajo'),
      l('pan', 20, '1 rebanada de pan'), l('aceite_oliva', 15, '1 cucharada de aceite'), l('sal', 2, 'sal')],
    ['Triturar todo junto.', 'Enfriar en la nevera antes de servir.']),
  rec('sopa_verduras', 'Sopa de verduras con pasta', ['cena'], 25, 'sopa',
    [l('caldo_verduras', 300, '1 vaso y medio de caldo de verduras'), l('zanahoria', 50, '1 zanahoria pequeña'),
      l('cebolla', 30, '¼ de cebolla'), l('pasta', 30, '1 puñado de fideos')],
    ['Hervir el caldo con las verduras en trozos pequeños.', 'Añadir los fideos y cocer 6 minutos.']),
];

// Productos: [ingrediente, € por kg (o por ud) en carrefour, formatos, cadenas si no están en todas].
// El formato grande (el segundo) sale un 12,5 % más barato por unidad.
type Fila = [string, number, number[], Cadena[]?];
const TABLA: Fila[] = [
  ['sal', 0.6, [1000]], ['aceite_oliva', 7.5, [500, 1000]], ['ajo', 8, [200]], ['cebolla', 1.5, [1000]],
  ['tomate', 2.5, [500, 1000]], ['patata', 1.2, [1000, 3000]], ['zanahoria', 1.3, [1000]], ['pimiento', 3, [500]],
  ['calabacin', 2, [500]], ['espinacas', 6, [250, 500]], ['lechuga', 3, [300]], ['platano', 1.8, [1000]],
  ['manzana', 2, [1000]], ['naranja', 1.3, [1000]],
  ['lentejas', 4, [500, 1000]], // 500 g a 2 € y 1000 g a 3,5 € en carrefour
  ['garbanzos', 3, [500, 1000]], ['alubias', 3.4, [500, 1000]], ['arroz', 1.6, [1000]], ['pasta', 1.5, [500, 1000]],
  ['pasta_sin_gluten', 5, [500]], ['pan', 3, [400]], ['pan_sin_gluten', 9, [300], ['carrefour', 'alcampo']],
  ['copos_avena', 3, [500]], ['huevo', 0.3, [6, 12]], ['leche', 0.9, [1000]], ['yogur', 2, [500]], ['queso', 9, [250]],
  ['pollo', 6.5, [500, 1000]], ['ternera', 11, [500]], ['jamon_serrano', 20, [100, 200]],
  ['merluza', 9, [400]], ['salmon', 14, [300]], ['atun_lata', 11, [160]],
  ['miel', 8, [250, 500]], ['nueces', 12, [200], ['carrefour', 'aldi']], ['chocolate_negro', 10, [200]],
  ['caldo_verduras', 1.5, [1000]],
];
const FACTOR: Partial<Record<Cadena, number>> = { carrefour: 1, aldi: 0.85, alcampo: 1.05 }; // aldi, el más barato

const productos: Producto[] = [];
export const eurosPorProducto: Record<string, number> = {};
for (const [ingrediente, tarifa, formatos, cadenas] of TABLA) {
  const i = ingredientes.find((x) => x.id === ingrediente)!;
  for (const cadena of cadenas ?? (['carrefour', 'aldi', 'alcampo'] as Cadena[])) {
    formatos.forEach((cantidad, n) => {
      const id = `${cadena}-${ingrediente}-${cantidad}`;
      const base = i.unidad === 'ud' ? cantidad * tarifa : (cantidad * tarifa) / 1000;
      productos.push({ id, cadena, ingrediente, nombre: `${i.nombre} ${cantidad} ${i.unidad}`, cantidad });
      eurosPorProducto[id] = Math.round(base * FACTOR[cadena]! * (n === 0 ? 1 : 0.875) * 100) / 100;
    });
  }
}

export const catalogo: Catalogo = { ingredientes, recetas, productos };
