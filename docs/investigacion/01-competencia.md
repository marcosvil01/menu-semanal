# 01 · Estudio de competencia y prior art

Fecha de la investigación: 2026-12-05. Alcance: apps de código abierto, apps comerciales (internacionales y España) y síntesis para una app nueva de menú semanal para España (desayuno/comida/cena, presupuesto, lista de la compra con precios reales, dietas, 14 alérgenos).

## 0. Resumen en 10 líneas

1. Lo abierto (Mealie, Tandoor, Grocy, KitchenOwl) resuelve «gestor de recetas + lista de la compra» pero **ninguno** tiene precios reales de supermercado, presupuesto como restricción del planificador ni filtro serio de alérgenos. Son herramientas de hobby/self-hosting, sin datos de España.
2. Lo comercial grande es anglosajón. **Mealime cerró el 21-10-2026** (Albertsons), **Yummly cerró en dic-2024**, **Paprika pasó a suscripción** (Paprika 4) y las reseñas lo castigan. Hay un hueco de confianza: la gente teme que le quiten la app o sus datos.
3. En España ya existe una **oleada 2025-26 de apps pequeñas** con IA que prometen justo «menú + presupuesto + precios de tu súper» (CestaChef, Yuma, Whipp, Super). Son competencia directa, muy nuevas (0-1.100 valoraciones), con muro de pago agresivo y quejas de «engaño» en reseñas. Calidad de datos y confianza son el hueco, no la idea.
4. Los comparadores españoles (Soysuper/OCU, OCU Market, Tiendeo) comparan **cestas**, no planifican **comidas**. Soysuper tiene recetas→carrito desde 2016 pero solo como afiliación a webs de recetas.
5. Quejas repetidas en todo el sector: recetas repetitivas o absurdas, cantidades irreales (10,5 kg de mango), lista de la compra enorme/no personalizable, paywall tras rellenar el onboarding, cobros automáticos, sincronización rota entre dispositivos.
6. Nadie combina bien: presupuesto duro + despensa + sobras + varios miembros con restricciones distintas + estacionalidad + precio real por ración.

## 1. Metodología y límites

- GitHub: estadísticas y issues con `gh api` el 2026-12-05 (datos exactos). Reacciones = suma de reacciones de usuarios en la issue.
- App Store: API pública de iTunes (lookup y RSS de reseñas, tiendas `us` y `es`), 2026-12-05. Ejemplos de reseñas negativas = muestra de las ~150 más recientes, **no estadística representativa**.
- Webs oficiales de precios/cierres leídas directamente (Mealime, Eat This Much, Plan to Eat, Paprika, OCU).
- **No verificado / limitaciones:** Reddit bloquea el acceso de la herramienta, así que **no hay citas de Reddit**; el sentimiento viene de App Store, GitHub y blogs. Muchos blogs comparativos son de competidores (Cooklang, Fitia, Plan to Eat, NutriScan, Eat This Much): se usan solo para datos fácticos y se marca el sesgo. Google Play y Trustpilot no se analizaron. PlateJoy: no se encontró información fiable (estado **no verificado**).

## 2. Código abierto

Datos de GitHub (2026-12-05):

| Proyecto | Stars | Licencia | Stack | Actividad | Última versión |
|---|---|---|---|---|---|
| [Mealie](https://github.com/mealie-recipes/mealie) | 14.085 | AGPL-3.0 | Python (FastAPI*) + Vue/TS | commit hoy; 107 issues abiertas | v3.32.0 (2026-12-02) |
| [Tandoor Recipes](https://github.com/TandoorRecipes/recipes) | 8.758 | AGPL-3.0 **+ Commons Clause** ([LICENSE](https://github.com/TandoorRecipes/recipes/blob/develop/LICENSE.md)) | Python (Django*) + Vue/TS | commit 2026-12-01; 447 issues abiertas | 2.7.9 (2026-12-01) |
| [Grocy](https://github.com/grocy/grocy) | 9.732 | MIT | PHP (Blade/JS) | commit 2026-12-01; 140 issues | v4.7.1 (2026-09-04) |
| [KitchenOwl](https://github.com/TomBursch/kitchenowl) | 3.913 | AGPL-3.0 | Flutter (Dart) + Python | commit 2026-11-30; 352 issues | v0.9.1 (2026-11-30), aún «beta» |
| [RecipeSage](https://github.com/julianpoy/RecipeSage) | 1.027 | otra (no estándar) | TypeScript | activo | n/d |
| [Cooklang](https://github.com/cooklang/cooklang-rs) (formato de recetas) | 128 (rs) | MIT | Rust | activo | n/d |

\* Framework (FastAPI/Django) por conocimiento propio; GitHub solo confirma los lenguajes.

Otros repos de «meal planner» en GitHub: el siguiente tras Mealie tiene 123 stars (búsqueda `gh search repos "meal planner"`). Es decir, **no hay ningún proyecto abierto serio centrado en planificar menús con presupuesto**; los extras (p. ej. `hawkinslabdev/mealie-planner`, 42 stars; `merran-app/merran`, 39; `groly`, 60) son satélites pequeños.

### 2.1 Mealie
- **Bien:** importación de recetas por URL (cientos de webs), importación con IA (URL, vídeo, foto, texto), planificador semanal, lista de la compra organizada por secciones del súper, API REST, migraciones desde Tandoor/Paprika/Plan to Eat/etc. ([docs](https://docs.mealie.io/), [README](https://github.com/mealie-recipes/mealie)). Mejor UI y comunidad de los abiertos.
- **Huecos (issues/discusiones):** peticiones abiertas de rango de cantidades, conversión volumen→peso por densidad, filtros de macros en el explorador, «excluir ingredientes» en el buscador, guardar raciones en el plan, elegir sustitución de ingrediente al pasar a la lista ([discusiones](https://github.com/mealie-recipes/mealie/discussions)). Filtro de alérgenos/dietas pedido en [#6854](https://github.com/mealie-recipes/mealie/issues/6854) (cerrada; no he verificado si se llegó a implementar). Nutrición «básica (scraped)» según [comparativa de Cooklang](https://cooklang.org/blog/42-tandoor-vs-mealie-vs-kitchenowl/) (sesgada). Errores de parseo de ingredientes y de unidades ([#9335](https://github.com/mealie-recipes/mealie/issues/9335)). Sin presupuesto ni precios.

### 2.2 Tandoor
- **Bien:** el más completo: varias comidas por día, listas desde el plan o recetas, nutrición con propiedades por alimento (incluida una propiedad «Precio» que calcula coste de receta a mano, [#1342](https://github.com/TandoorRecipes/recipes/issues/1342)), IA para importar, espacios multiusuario ([README](https://github.com/TandoorRecipes/recipes)).
- **Huecos:** peticiones más reaccionadas: integración con **Bring!** ([#911](https://github.com/TandoorRecipes/recipes/issues/911), 19 reacciones), varias imágenes ([#1446](https://github.com/TandoorRecipes/recipes/issues/1446)), integración con **Grocy** ([#86](https://github.com/TandoorRecipes/recipes/issues/86), 14), rediseño de unidades ([#1954](https://github.com/TandoorRecipes/recipes/issues/1954)), notas en lista de la compra. **Marcado de alérgenos/dietas pedido desde 2022 y aún abierto** ([#2022](https://github.com/TandoorRecipes/recipes/issues/2022)). **Licencia**: AGPL + Commons Clause prohíbe «vender» el software/servicio; hay [issue de conflicto de licencia](https://github.com/TandoorRecipes/recipes/issues/238) con 23 comentarios. Despliegue más pesado (PostgreSQL + varios contenedores). Los precios son manuales.

### 2.3 Grocy
- **Bien:** inventario/despensa real: stock, caducidades, mínimos, códigos de barras (lookup en Open Food Facts), tareas, recetas y plan de comidas ligado a stock ([README](https://github.com/grocy/grocy)).
- **Huecos (las más reaccionadas):** import/export/backup ([#129](https://github.com/grocy/grocy/issues/129), 54), **OCR de tickets de compra** ([#404](https://github.com/grocy/grocy/issues/404), 37), sumar campos numéricos por receta/plan ([#413](https://github.com/grocy/grocy/issues/413), 29), sububicaciones, edición masiva, **comparación de precios** ([#1653](https://github.com/grocy/grocy/issues/1653), 16), coste medio de producto padre ([#721](https://github.com/grocy/grocy/issues/721)). UI de «ERP doméstico», curva de aprendizaje alta, un solo usuario centrado. No es un planificador de menús.

### 2.4 KitchenOwl
- **Bien:** lista de la compra en tiempo real entre varios usuarios, recetas, plan de comidas, **gastos compartidos** ([README](https://github.com/TomBursch/kitchenowl)). App nativa Flutter.
- **Huecos:** integración con Mealie y Tandoor ([#90](https://github.com/TomBursch/kitchenowl/issues/90), 19 reacciones), imágenes en ítems, iconos personalizados, paso a paso, despensa/inventario ([#10](https://github.com/TomBursch/kitchenowl/issues/10), [#1040](https://github.com/TomBursch/kitchenowl/issues/1040)), widgets, calendario. Aún 0.9.x.

### 2.5 Lo que revelan las peticiones abiertas
| Necesidad recurrente | Dónde aparece |
|---|---|
| Integrarse con la **app de lista de la compra** que ya usa la gente (Bring!, Home Assistant) | Tandoor #911, #1136; Mealie #9366 |
| **Despensa/stock** unida al recetario | Tandoor #86; KitchenOwl #10, #1040; Grocy como parche |
| **Alérgenos y dietas** como filtro duro | Tandoor #2022; Mealie #6854 |
| **Precios/coste** automático | Tandoor #1342 (solo manual); Grocy #1653 |
| Nutrición agregada por día/plan | Grocy #413; Tandoor #4348; Mealie (macros en explorador) |
| Importar/exportar sin perder datos | Grocy #129; Tandoor #79 |
| **Escaneo OCR** de tickets | Grocy #404 |

Conclusión: los abiertos son buenos como **almacén de recetas**; la capa «planificar con restricciones y datos de mercado» está vacía. Además ninguno tiene datos de España (precios, alérgenos de productos locales, temporada).

## 3. Apps comerciales internacionales

| App | Modelo / precio (fuente) | Fortalezas | Quejas / riesgos |
|---|---|---|---|
| **Eat This Much** | Gratis (1 día); Premium **5 $/mes facturado anual** ([pricing](https://www.eatthismuch.com/pricing)). Premium: semana, lista automática, entrega de súper, **sobras automáticas**, planes favoritos, PDF. Tiene «Cost-Saving Pantry» (despensa). iOS 4,72 (22.217 val.) | Planes por calorías/macros; sobras; integraciones de entrega (EE. UU.) | Reseñas: recetas «bizarras» repetidas aunque las bloquees; **«Budget?»: anuncia presupuesto y no lo encuentra**; cantidades absurdas («10,5 kg de mango», cobro anual automático de 70 € — tienda ES). Lista de la compra enorme y poco personalizable ([reseña](https://www.promealplan.com/en/blog/eat-this-much-review-2026)). Sin datos de España |
| **Mealime** | **Cerrada el 21-10-2026**: Albertsons la migra a Meals Hub, borra los datos de usuario ([aviso oficial](https://www.mealime.com/closing)). Antes: Pro 5,99 $/mes | Perfiles, recetas rápidas, lista limpia | Cierre = riesgo de confianza; usuarios migrando a Samsung Food/ETM ([reseña iOS Samsung Food](https://itunes.apple.com/us/rss/customerreviews/id=1133637674/json)) |
| **Plan to Eat** | 5,95 $/mes o **49 $/año**, 14 días sin tarjeta, 60 días devolución; **compartible con el hogar**; nutrición y macros ([pricing](https://www.plantoeat.com/pricing)). iOS 4,84 (6.114) | Plan→lista automática, clipper de recetas, sin anuncios | Parece centrada en que tú rellenes el plan (sin generación automática; conocimiento propio, no verificado); reseña: «era gratis hasta que no lo fue» y perdió recetas |
| **Paprika 4** | Antes pago único; ahora **suscripción Premium** (Paprika 3 con descuento); gratis limitado a 50 recetas sin sync ([paprikaapp.com](https://paprikaapp.com)). iOS 4,89 (54.801) | Mejor gestor de recetas personal, listas por pasillo | Reseñas 1-2 estrellas: «quitaron funciones de una app de pago»; importación por URL rota (muestra de reseñas iOS) |
| **Samsung Food (Whisk)** | Gratis; **Food+ ≈ 6,99 $/mes o 60 $/año** (EE. UU.), 6,99 £ (UK) ([Android Authority](https://www.androidauthority.com/samsung-food-3517054/)). iOS 4,78 (6.496) | Gratis y ya en España; recetas, comunidad, IA | Sync de lista entre dispositivos fallido (reseña), anuncios, UX confusa; plan completo solo de pago |
| **Yummly** | **Cerrada dic-2024** (Whirlpool) ([The Spoon](https://thespoon.tech/whirlpool-lays-off-entire-team-for-cooking-and-recipe-app-yummly/), [reporte del cierre](https://techissuestoday.com/the-end-of-an-era-as-yummly-smart-thermometer-cooks-its-final-meal)) | — | Segundo cierre de app grande en dos años |
| **PlateJoy** | **No verificado** (sin fuentes fiables sobre su estado actual) | — | — |
| **eMeals, Cozi, BigOven, Recipe Keeper** | Suscripciones 5-10 $/mes (eMeals, [Xataka 2020](https://xataka.com/basics/aplicaciones-para-organizar-tus-menus-semanales-planificar-mejor-tus-comidas), datos antiguos) | Listas colaborativas (Cozi), sobras (BigOven) | Enfocadas a EE. UU.; «envío a Amazon/Walmart poco útil en España» (Xataka) |
| **Jow** (Francia) | Gratis con compras in-app; se pasó a suscripción según reseña FR de la App Store; compra en súper vía Instacart en EE. UU. | Menús + compra en un clic en Francia | En España **no verificado** que opere (ficha ES en francés, 11 valoraciones). Reseñas EE. UU.: checkout falla, cobros por pedidos no recibidos |

Patrón: **modelo de suscripción 4-7 $/mes (≈40-60 $/año)**, prueba corta, onboarding largo antes del paywall, y cierres/cambios de modelo recurrentes.

## 4. Mercado español

### 4.1 Comparadores de precios (no planifican menús)
| Producto | Qué hace | Notas |
|---|---|---|
| **Soysuper** | Compara tu cesta en ~9 súpers online (Mercadona, Carrefour, Alcampo, El Corte Inglés, Hipercor, Eroski, Condis, DIA, Caprabo); escanea códigos; envía la cesta al súper ([Androidphoria](https://androidphoria.com/aplicaciones/apps-para-comparar-precios-de-supermercados-espana), [Xataka 2024](https://www.xataka.com/basics/mejores-apps-para-comparar-precios-supermercados)). Dice actualizar >150.000 productos en >4.700 códigos postales (cifras de un blog, **no verificadas**). El comparador de cesta de [OCU](https://www.ocu.org/consumo-familia/supermercados/consejos/como-usar-el-comparador-de-cesta-online) usa «Soy Super» y es solo para socios | Ya hace **receta → carro** (NLP del ingrediente a producto) pero como **afiliación para webs de recetas** (recetasgratis.net; Carrefour, DIA, Ulabox), [2016](https://www.alimarket.es/alimentacion/noticia_amp/215685/soysuper-traduce-recetas-en-carros-de-la-compra) |
| **OCU Market** | Escáner de productos con info nutricional y precio medio ([App Store](https://apps.apple.com/es/app/ocu-market/id1488298521)). iOS 3,67 (48) | Reseñas: escáner roto, registro obligatorio |
| **Tiendeo/Ofertia** | Catálogos y ofertas ([Tiendeo iOS 4,54, 8.800](https://apps.apple.com/es/app/tiendeo-cat%C3%A1logos-y-ofertas/id489822377)) | Ofertas, no cesta ni dieta |
| **Apps de cada súper** | Mercadona iOS **3,09** (2.568): reseñas quejándose del pedido mínimo (~60 €) y envío ([ficha](https://apps.apple.com/es/app/mercadona/id1368037685)) | Mercadona no tiene API pública oficial (no verificado: ver §7) |

Dato de mercado útil para el argumento de venta: el estudio OCU 2026 (101.520 precios, 690 establecimientos, cesta de 244 productos) cifra el **ahorro medio anual de elegir el súper más barato en 1.310 €** (≈20 % del gasto medio de 6.602 €), con enorme variación por ciudad ([nota de prensa OCU](https://www.ocu.org/organizacion/prensa/notas-de-prensa/2026/supermercados250926)).

### 4.2 Planificadores de menú en español
**Generación 2020 (Xataka):** Planifood, Nootric, Dommuss, Rcetas, Recetas Eroski Consumer, Nestlé Cocina, Nooddle, etc. De 17 apps, **ninguna con precios de supermercado**, solo Planifood con alergias ([Xataka](https://xataka.com/basics/aplicaciones-para-organizar-tus-menus-semanales-planificar-mejor-tus-comidas); artículo de 2020, puede estar obsoleto).

**Oleada 2025-26 (fichas App Store ES, iOS, 2026-12-05):** muy recientes y con IA.

| App | Lanzada | Valoración | Qué promete | Precio / quejas |
|---|---|---|---|---|
| [CestaChef](https://apps.apple.com/es/app/id6779004897) | 2026-07 | 4,72 (335) | Elige súper (Mercadona, Carrefour, Dia, Alcampo, Eroski, Consum, Ahorramás, Aldi…), **precios reales**, presupuesto, desayuno/comida/cena, **alergias como filtro duro** (gluten, lactosa, frutos secos, pescado, huevo, soja), **despensa**, utensilios (airfryer), modo cocina; Premium: dieta por calorías, **combinar súpers y batch cooking** | Plan básico gratis; precio premium no visible |
| [Yuma](https://apps.apple.com/es/app/id6811329112) | 2026-09 | 4,75 (397) | Solo **cenas**; presupuesto; lista con **precios estimados «de nuestro propio catálogo»**; recetas y fotos **generadas por IA**; sin afiliación a súpers | Suscripción semanal/mensual/anual |
| [Whipp](https://apps.apple.com/es/app/id6778126199) | 2026-10 | 4,72 (1.120) | Solo cenas; presupuesto; lista con total; macros; electrodomésticos | Reseñas 1★ (15 de 28 negativas en muestra): «no te dicen que hay que pagar hasta rellenarlo todo», 40 €/año, no deja unirse al hogar |
| [Menú y Lista Compra – Super](https://apps.apple.com/es/app/id6779308914) | 2026-06 | 4,44 (483) | Súper (Mercadona, Aldi, Lidl, Carrefour, Dia, Alcampo), presupuesto, dieta, plan de tápers | **44,99 €/año**, todo tras suscripción (prueba 7 días) |
| Eatr | 2024 | 4,27 (1.887) | Plan por tiempo/dieta | 101 de 108 reseñas recientes negativas: cobros no autorizados, paywall |
| Nootric | — | 4,48 (2.117) | Dietista por chat (de pago) | Reseñas: «soy vegana y me recomienda atún», «nada personalizado», nadie responde |
| Fitia | — | 4,86 (17.740 ES) | Calorías + planes, plan familiar hasta 6 | 12 meses 39,99 € (ES); reseñas ES: «gratis» que no lo es, recetas repetidas, calorías que no cuadran con el etiquetado ES ([Fortune](https://www.fortune.com/article/fitia-app-review/)) |
| CookNest | 2025-04 | 4,77 (2.604) | Guardar recetas de redes con IA, plan y lista | Reseñas: suscripción obligatoria |

Qué implica: (a) la idea «menú + presupuesto + precios de tu súper» **ya no es novedad** en España; (b) los precios son **estimaciones de catálogo propio** (Yuma lo admite) o no explican su fuente; (c) desayuno+comida+cena+batch+despensa solo aparece en CestaChef y como extra de pago; (d) el patrón de **paywall tras onboarding** genera reseñas de «engaño»; (e) ninguna acredita alérgenos con trazabilidad (los 14, trazas).

## 5. Qué dicen los usuarios (síntesis)
Evidencia: reseñas iOS EE. UU./ES (muestra), GitHub, blogs. Sin Reddit (bloqueado).
- **Paywall opaco:** «te piden todos tus datos y luego 59 €» (Fitia ES), Whipp, Eatr, Mealime Pro «el plan completo bloqueado» ([blog sin metodología clara](https://unstar.app/blog/allrecipes-yummly-nyt-cooking-paprika-mealime-recipe-apps-ranked-2026)).
- **Recetas repetitivas o malas:** Eat This Much, Mealime Pro, Fitia («siempre el mismo plato»).
- **Cantidades/listas poco realistas:** ETM (mango 10,5 kg), lista «ENORME» para una semana (blog), sin avisar de lo que ya tienes.
- **Restricciones ignoradas:** Nootric (vegana → atún); Tandoor/Mealie sin filtro de alérgenos.
- **Cambiar el plan rompe la lista** (Mealime Pro, [foro](https://community.mealime.com/t/what-would-make-mealime-better-for-you/28/57)).
- **Pérdida de datos/cierres:** Mealime, Yummly, Plan to Eat («perdí mis recetas»), Paprika.
- **Sync y hogar:** Samsung Food (lista no sincroniza), Whipp (no permite unirse a hogar).

## 6. Síntesis

### 6.1 Requisitos mínimos (table-stakes)
Importar recetas (URL/foto/texto), plan semanal arrastrable, lista de la compra automática agrupada por sección/pasillo, escalado de raciones, filtros de dieta básicos (vegetariano, vegano, sin gluten…), compartir con el hogar, sincronización fiable entre dispositivos, exportar tus datos, modo cocina (pantalla encendida), favoritos y reutilizar semanas anteriores, nutrición básica por ración, funcionamiento offline razonable.

### 6.2 Lo que nadie hace bien
| Hueco | Estado actual |
|---|---|
| **Presupuesto como restricción dura** con precios reales por supermercado (ticket final realista, no «estimado») | ETM sin él (reseña), Tandoor manual, apps ES con estimaciones propias |
| **Coste por ración** y por semana con precio unitario real (€/kg, €/l), según formato y marca | Solo manual en Tandoor |
| **Alérgenos (14, UE) como invariantes** con trazabilidad, trazas y marcas concretas | Filtros booleanos; ninguna app abierta; ES solo 6 alérgenos en CestaChef |
| **Varios miembros con restricciones distintas** en una sola cena (adaptar el plato, no hacer 3 menús) | Perfiles por persona (Mealime, Fitia), sin plato «base + variante» |
| **Despensa + sobras + caducidad** integradas en el plan | Grocy (sin planificador), ETM premium, CestaChef despensa básica |
| **Cocina por tandas (batch cooking)** y reaprovechamiento entre días | Solo extra premium en CestaChef |
| **Estacionalidad + precio** (fruta/verdura de temporada en España) | No encontrada en ninguna app |
| **Transparencia del origen del precio y de la fecha** | Nadie lo muestra |
| **Honestidad en el modelo de negocio** (precio visible antes del onboarding, exportación, sin lock-in) | Quejas generalizadas |
| **Integración con el flujo de compra real** (cesta online del súper) | Soysuper/OCU para cestas; Mercadona sin API pública |

### 6.3 Ideas concretas para ser claramente mejor
Ordenadas por impacto/coste (valoración propia, no de las fuentes):

1. **Plan que cumple un presupuesto garantizado** y muestra el ticket por súper (Mercadona vs Carrefour vs mixto) con **fecha y fuente del precio**; si un producto sube, recalcular y proponer sustitución. Diferencial frente a «estimaciones propias» de Yuma.
2. **Optimizador de compra + plan**: elegir recetas que **comparten ingredientes** y formatos (un paquete de 500 g se usa en 2 comidas) para minimizar tirar comida y sobrante pagado; el coste real es el del paquete, no el de los 200 g usados.
3. **Alérgenos de nivel regulatorio**: los **14 del Reglamento (UE) 1169/2011** ([EUR-Lex](https://eur-lex.europa.eu/eli/reg/2011/1169/oj); lista conocida, no re-leída en esta sesión) como restricción dura por persona, con trazas y datos de producto (Open Food Facts) para la lista de la compra: «este producto concreto contiene/puede contener X». Evitar fallos tipo «vegana → atún».
4. **Hogar con restricciones mixtas**: una receta «base» + variantes por persona (sin lactosa, raciones de niño, celíaco en la misma cena) y lista consolidada.
5. **Despensa viva**: se descuenta al planificar, entra al comprar (importar lista/ticket; OCR de ticket es la 2.ª petición de Grocy) y avisa de caducidades; la receta «gasta» primero lo que caduca.
6. **Sobras y batch cooking como objetos del plan**: cocinar 1 vez, comer 2-3 (con raciones y congelación); tandas de domingo; transformar sobras («pollo asado → tacos»).
7. **Temporada y precio**: sugerir fruta/verdura de temporada en España, que además suele ser más barata; mostrar «esta semana: calabacín –30 %» (requiere histórico de precios).
8. **Coste por ración y comparativa «cocinar vs. comprar hecho»** visible en cada plato, junto con macros.
9. **Desayuno/comida/cena + tápers y comidas fuera**: marcar comidas de oficina/colegio/restaurante (el menú escolar lo trae Planifood; ninguna app lo integra bien).
10. **Datos tuyos y portables**: exportación completa (JSON/Markdown/Cooklang), importación desde Paprika/Mealie/Tandoor, sin lock-in. Convierte el cierre de Mealime/Yummly en argumento de venta.
11. **Modelo de negocio honesto**: precio visible antes del onboarding, plan gratuito útil (semana + lista), pago anual único con el recordatorio de renovación; evita las reseñas de «engaño» que sufren Whipp/Eatr/Fitia. El comparador de cesta puede ser el enganche (el ahorro medio de 1.310 €/año de OCU es el mensaje).
12. **Explicabilidad**: «por qué esta cena» (precio, temporada, ingredientes ya en despensa), botón «cambiar» con 3 alternativas equivalentes en coste y alérgenos.
13. **Datos de calidad antes que IA**: recetas con cantidades verificadas y porciones realistas; usar IA para elegir/combinar, no para inventar platos y fotos (Yuma crea recetas y fotos con IA; quejas de recetas absurdas en ETM). Validación determinista de nutrientes y alérgenos fuera del LLM.

### 6.4 Diferencial defendible
La combinación «**precios reales y datados por súper de España + presupuesto duro + 14 alérgenos como invariantes + despensa/sobras/batch**» no la ofrece nadie hoy. Las apps nuevas españolas copian la mitad (menú + precio estimado); la parte difícil y defendible es **la base de datos de productos/precios/alérgenos y su frescura**, no la UI ni la IA.

## 7. Riesgos y datos a validar (no verificado)
- **Precios de Mercadona y otros:** no se encontró API oficial ni datos abiertos; hay scrapers comerciales (Apify) y varios repos de MCP no oficiales (`jjolmo/mercadona-mcp`, `keess0/mcp-mercadona`). **La licitud de extraer precios de `tienda.mercadona.es` no está verificada**: revisar aviso legal, robots.txt y asesoría jurídica antes de depender de ello ([guía iubenda](https://www.iubenda.com/es/?p=111939)). Los precios también varían por código postal y online ≠ tienda (OCU lo advierte en su comparador).
- **Datos de composición/alérgenos:** BEDCA (AESAN) es oficial pero pequeña (pocos alimentos y casi sin procesados, [Elsevier](https://www.elsevier.es/es-revista-endocrinologia-diabetes-nutricion-english-ed--413-articulo-spanish-food-composition-tables-databases-S2530018018300982)); AESAN publica [datos abiertos de alimentos y bebidas comercializados](https://www.aesan.gob.es/datos-abiertos/alimentos-y-bebidas). Cobertura y licencia de Open Food Facts en España: **no verificado** (suele ser ODbL, de conocimiento propio).
- **Responsabilidad:** alérgenos son un riesgo de seguridad real; avisos legales como los de Yuma («revisa siempre las etiquetas») son necesarios pero no suficientes. Tratar como funcionalidad crítica, con pruebas y trazabilidad.
- **Competencia española muy reciente**: valoraciones recientes y volumen pequeño; puede haber copias o cierres rápidos. No se analizaron sus webs ni Google Play.
- **Cifras de blogs** (Soysuper >150.000 productos, «hasta 40 % de ahorro», Fitia «10 M usuarios») son afirmaciones de terceros o del propio desarrollador y **no están verificadas**.
- Precios de apps: varían por región y fecha; confirmar en tienda antes de usarlos como referencia.

## 8. Fuentes principales
- GitHub (stats e issues, `gh api`, 2026-12-05): [Mealie](https://github.com/mealie-recipes/mealie), [Tandoor](https://github.com/TandoorRecipes/recipes), [Grocy](https://github.com/grocy/grocy), [KitchenOwl](https://github.com/TomBursch/kitchenowl).
- Comparativas de terceros (sesgadas, uso fáctico): [Cooklang: Tandoor vs Mealie vs KitchenOwl](https://cooklang.org/blog/42-tandoor-vs-mealie-vs-kitchenowl/), [selfhosting.sh](https://selfhosting.sh/compare/mealie-vs-tandoor/), [Fitia](https://fitia.app/es/aprende/articulo/mejores-apps-recetas-familiares-listas-de-compras/), [Eat This Much (review)](https://www.promealplan.com/en/blog/eat-this-much-review-2026).
- Oficiales: [Mealime cierre](https://www.mealime.com/closing), [ETM pricing](https://www.eatthismuch.com/pricing), [Plan to Eat pricing](https://www.plantoeat.com/pricing), [Paprika](https://paprikaapp.com), [OCU comparador](https://www.ocu.org/consumo-familia/supermercados/consejos/como-usar-el-comparador-de-cesta-online), [OCU supermercados 2026](https://www.ocu.org/organizacion/prensa/notas-de-prensa/2026/supermercados250926).
- App Store (API iTunes, `lookup` y `customerreviews`, tiendas us/es, 2026-12-05): fichas de Eat This Much (id981637806), Plan to Eat (id1215348056), Paprika (id1303222868), Fitia (id1448277011), Nootric (id1079309891), Samsung Food (id1133637674), CestaChef (id6779004897), Yuma (id6811329112), Whipp (id6778126199), Super (id6779308914), Eatr (id6479693198), CookNest (id6741486886), OCU Market (id1488298521), Mercadona (id1368037685).
- Prensa: [Soysuper recetas→carro](https://www.alimarket.es/alimentacion/noticia_amp/215685/soysuper-traduce-recetas-en-carros-de-la-compra), [Xataka comparadores](https://www.xataka.com/basics/mejores-apps-para-comparar-precios-supermercados), [Xataka menús](https://xataka.com/basics/aplicaciones-para-organizar-tus-menus-semanales-planificar-mejor-tus-comidas), [Samsung Food+ precio](https://www.androidauthority.com/samsung-food-3517054/), [Yummly cierre](https://thespoon.tech/whirlpool-lays-off-entire-team-for-cooking-and-recipe-app-yummly/).
