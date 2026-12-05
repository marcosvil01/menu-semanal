# Resumen de la investigación (2026-12-05)

Detalle en 01-competencia.md, 02-precios-supermercados.md, 03-datos-y-algoritmo.md.

## Hueco de mercado
- Open source (Mealie, Tandoor, Grocy, KitchenOwl): buenos gestores de recetas; sin precios reales, sin presupuesto, sin España.
- Comerciales: Mealime cerró (oct-2026), Yummly cerró (2024), Paprika pasó a suscripción. Quejas: menús repetitivos, cantidades absurdas, paywall, pérdida de datos.
- España: apps IA nuevas (CestaChef, Yuma, Whipp) con precios estimados; comparadores (Soysuper, OCU) no planifican.
- Nadie hace bien: presupuesto duro con precio real fechado, coste por ración, 14 alérgenos como invariante, comensales con restricciones distintas, despensa + sobras + batch cooking, temporada con precio, datos exportables.
- Diferencial defendible = base de datos (precios + ingredientes + alérgenos) y su frescura. No la UI ni la IA.

## Precios
- Sin API oficial en ninguna cadena. Mercadona: API interna usada por proyectos libres; precio depende del código postal.
- Carrefour: anti-bot fuerte. Lidl/Aldi: sin tienda online → solo crowdsourcing/folleto.
- Estrategia v1: catálogo canónico de ingredientes mapeado a producto por cadena; refresco diario/semanal a baja frecuencia; precio "orientativo, zona + fecha"; sin API pública de precios. v2: escáner/OCR de tickets.
- Riesgo legal: extracción sustancial de catálogo y condiciones de uso. Revisión jurídica antes de abrir al público.

## Datos y algoritmo
- Recetas: catálogo propio curado (150-300 platos). LLM ayuda a redactar, nunca decide alérgenos/cantidades.
- Nutrición: CIQUAL (abierta) + USDA (CC0); BEDCA solo con licencia AESAN.
- Alérgenos: 14 (Reglamento UE 1169/2011), 3 estados (contiene / puede contener / desconocido), peor caso. Nunca "seguro".
- Menú: filtro determinista de seguridad → optimizador MILP (HiGHS WASM en JS) con presupuesto, envases enteros, reutilización, variedad, temporada → validación independiente. LLM solo explica y sugiere sustituciones.
