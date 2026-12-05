# 03 - Datos y algoritmo de generación de menús

Investigación web, 2026-12-05. Convenciones: **[V]** = leído en fuente oficial o primaria; **[S]** = solo en fuente secundaria o snippet; **[NV]** = no verificado (conocimiento general o inferencia; comprobar antes de decidir). Nada de esto es asesoramiento legal.

---

## 0. Resumen ejecutivo y decisiones recomendadas

1. **Catálogo de recetas propio y curado** (150-300 platos de cocina casera española al inicio), con ingredientes estructurados (ID canónico + cantidad en g/ml/unidades). No hay dataset abierto español usable comercialmente con garantías. Scraping de webs de recetas: no como base del producto.
2. **El LLM no es autoridad ni de cantidades ni de alérgenos.** Puede ayudar a redactar borradores y a normalizar texto, pero alérgenos, dietas y nutrición se **calculan** de forma determinista a partir de ingredientes canónicos revisados por una persona.
3. **Nutrición:** núcleo con **CIQUAL** (licencia abierta francesa) + **USDA FDC** (CC0) como respaldo; **BEDCA** es la fuente "natural" para España pero su licencia no es abierta: pedir autorización por escrito a AESAN/BEDCA. **Open Food Facts** solo para productos de supermercado, aislado en tablas propias por la ODbL.
4. **Alérgenos:** modelo de 14 bits por ingrediente/producto, con estado de 3 valores (contiene / puede contener / desconocido). Nunca mostrar "seguro"; mostrar "no detectamos X según los datos que tenemos; confirma siempre en la etiqueta".
5. **Algoritmo:** filtrado duro determinista + **optimización entera (MILP o CP-SAT)** sobre recetas × huecos de la semana, con coste real por **envases**, reutilización de ingredientes, variedad y temporada como términos blandos. Heurística (greedy + búsqueda local) como respaldo rápido. LLM solo para explicar, sugerir sustituciones y parsear texto.
6. **Solver:** HiGHS (MIT) vía WebAssembly si el stack es JS/TS; OR-Tools CP-SAT (Apache 2.0) si se monta un microservicio Python.
7. **Precios de supermercado** es el punto más frágil (legal y técnico). Ver 5.4.
8. Alergias, religión (halal/kosher) y salud son **datos de categoría especial** (RGPD art. 9) **[NV]**: minimizar, cifrar, consentimiento explícito. Consultar con un abogado antes del lanzamiento.

---

## 1. Datos de recetas

### 1.1 Fuentes abiertas / APIs y licencias

| Fuente | Licencia | Uso comercial | Comentario |
|---|---|---|---|
| Wikibooks "Cookbook" (volcado en HF `gossminn/wikibooks-cookbook`) | CC BY-SA 4.0 **[S]** | Sí, con atribución y **share-alike** | Contagia a derivados; poco material español de calidad **[NV]** |
| tastyR (Allrecipes) | CC0 en el paquete R **[S]** | Dudoso: la licencia del paquete no limpia el contenido de origen | En inglés, no sirve |
| RecipeNLG (derivados en HF) | cc-by-nc-4.0 en un derivado **[S]** | **No** | Excluir |
| UCI recipe-reviews | CC BY 4.0 **[S]** | Sí | Reseñas, no catálogo |
| HF `somosnlp/RecetasDeLaAbuela` | openrail **[S]** | Ambiguo (OpenRAIL tiene restricciones de uso) | Procedencia de las recetas no verificada |
| HF `Frorozcol/recetas-cocina` | MIT **[S]** | Una licencia MIT sobre datos scrapeados no garantiza que el autor tuviera derechos | Procedencia desconocida |
| HF `iXrst/RecetasSomosNLP` | apache-2.0 **[S]** | Igual que el anterior | Procedencia desconocida |
| Spoonacular API | Propietaria; atribución; si dejas de pagar hay que **borrar los datos** obtenidos **[S]** | De pago | Inglés; dependencia fuerte; no sirve como base propia |
| Edamam | No verificado | | **[NV]** |

Conclusión: **no hay dataset abierto en español con licencia limpia y datos estructurados**. Los datasets de Hugging Face en español existen pero su procedencia (scrapeo) no está documentada; usarlos comercialmente es un riesgo de derechos. Hay que mirar la ficha de cada dataset antes de tocarlos.

Fuentes: https://huggingface.co/datasets/gossminn/wikibooks-cookbook/raw/main/README.md · https://huggingface.co/datasets/somosnlp/RecetasDeLaAbuela · https://huggingface.co/datasets/Frorozcol/recetas-cocina · https://huggingface.co/datasets/iXrst/RecetasSomosNLP · https://stat.ethz.ch/CRAN/web/packages/tastyR/refman/tastyR.html · https://apis.io/plans/spoonacular/spoonacular-plans-pricing/

### 1.2 Estatus legal de una receta (contexto)

- EE. UU.: la lista de ingredientes y el procedimiento básico **no** son protegibles por copyright; sí puede serlo el texto descriptivo creativo (Publications Int'l v. Meredith, 7th Cir. 1996; Copyright Alliance). https://law.resource.org/pub/us/case/reporter/F3/088/88.F3d.473.95-3530.95-3485.html · https://copyrightalliance.org/are-recipes-cookbooks-protected-by-copyright/
- UE: no hallé análisis específico de recetas **[NV]**. Sí aplica la Directiva 96/9/CE (derecho *sui generis* sobre bases de datos: extracción/reutilización de parte sustancial de una base con inversión sustancial), traspuesta en España por la Ley 5/1998. https://eur-lex.europa.eu/ES/legal-content/summary/legal-protection-databases.html
- Minería de textos y datos: art. 67 del RDL 24/2021 (traspone arts. 3 y 4 de la Directiva 2019/790); permite TDM salvo reserva de derechos legible por máquina; la regulación comercial/investigación es poco clara **[S]**. https://www.cuatrecasas.com/es/spain/articulo/ue-transposicion-de-la-directiva-ue-2019-790-i
- **Derivación práctica:** reescribir recetas con tus propias palabras a partir de conocimiento culinario común (ingredientes y pasos son hechos) es de bajo riesgo; copiar texto, fotos o volcar la base de una web, no.

### 1.3 Importar desde URL (schema.org/Recipe)

- Google documenta `Recipe` en JSON-LD (formato recomendado) con `recipeIngredient`, `recipeInstructions`, `nutrition`, tiempos, etc. https://developers.google.com/search/docs/appearance/structured-data/recipe
- Librerías: `recipe-scrapers` (Python, MIT; solo parsea HTML, tú descargas la página; hay un modo genérico por schema.org) y Mealie (usa schema.org con respaldo heurístico) **[S]**. https://github.com/hhursev/recipe-scrapers · https://pypi.org/project/recipe-scrapers/
- Para parsear líneas de ingredientes: `ingredient-parser-nlp` (Python; ~89,6 % de acierto por frase en una beta antigua; licencia no verificada; entrenado en inglés, habría que **reentrenar o complementar para español**) **[S/NV]**. https://github.com/strangetom/ingredient-parser
- **Diseño recomendado:** importar por URL como función **privada del usuario** ("guardar mi receta"): se guarda en su cuenta, no entra en el catálogo compartido ni se publica. Respetar robots.txt/ToS. La calidad del schema.org es irregular (cantidades en texto libre, a menudo sin `nutrition`): pasar por el normalizador de la sección 5 y pedir confirmación al usuario.

### 1.4 ¿Generar recetas con LLM?

- Evidencia: estudio de 2023 sobre "robo-diets" de ChatGPT para personas con alergias: en 4 de 56 dietas (7,1 %) apareció un alérgeno prohibido (p. ej. leche de almendras en dieta sin frutos secos) y la preocupación principal fueron las inexactitudes en porciones/calorías. Modelo de enero 2023; los modelos actuales serán mejores pero **no hay estudio reciente amplio verificado** **[S]**. https://pubmed.ncbi.nlm.nih.gov/37269717/
- Otro trabajo (Univ. Washington): las recetas de IA generativa no garantizan precisión nutricional frente a las de un dietista **[S]**. https://arxiv.org/html/2502.02028v2
- **Veredicto:** viable como **herramienta editorial** (borrador → revisión humana → validación automática), **no** como generación en tiempo de ejecución para el usuario final. Riesgos: cantidades inventadas, mezcla de unidades, alérgenos ocultos (salsa Worcestershire, caldo comercial, sulfitos), recetas físicamente incoherentes.
- Uso seguro del LLM: (a) extraer ingredientes de texto libre a JSON con esquema estricto, (b) proponer sustituciones que luego validan las reglas, (c) redactar descripciones/pasos. Siempre con salida estructurada validada y **sin que el LLM decida alérgenos**.

### 1.5 Estrategia recomendada para el catálogo base

1. **Núcleo editorial (fase 1):** 150-300 platos de cocina casera española (legumbres, arroces, guisos, tortillas, ensaladas, pescados, platos de cuchara, desayunos y cenas ligeras) escritos por el equipo, cubriendo cada franja y cada dieta con suficiente holgura (un celíaco vegano necesita opciones de verdad).
2. **Pipeline:** borrador (humano o LLM) → ingredientes canónicos con cantidades en g/ml/ud → cálculo automático de alérgenos, etiquetas de dieta y nutrición/ración → revisión humana de los datos calculados (especialmente "lo raro": caldos, embutidos, salsas) → publicar con `version` y `revisado_por/fecha`.
3. **Metadatos de planificación:** raciones, tiempo activo y total, dificultad, apto batch cooking/congelable, "se come frío/tupper", coste estimado, proteína principal, estilo (cuchara, plancha, horno), meses de temporada.
4. **Aportes del usuario** (recetas propias/URL) en espacio privado; no mezclar con el catálogo salvo moderación y cesión de derechos expresa en los términos.
5. Revisión periódica y trazabilidad: cada cambio de ingrediente recalcula alérgenos y nutrición; test automático que falle si una receta tiene un alérgeno no declarado frente a la lista de ingredientes.

---

## 2. Datos nutricionales

| Base | Cobertura | Licencia / acceso | Uso en el producto |
|---|---|---|---|
| **BEDCA** (AESAN) | Alimentos españoles, red EuroFIR, codificada con FoodEx2 (visible en el dashboard de EFSA) **[S]**; nº de alimentos **[NV]** | **No abierta.** Pie de web "todos los derechos reservados" (Consorcio BEDCA/AESAN) **[V]**. Condiciones de uso (v1.0): reproducción o uso distinto del personal/educativo/no comercial de los datos electrónicos requiere **autorización expresa** de AESAN/BEDCA, citar fuente, no alterar el significado **[S]**. Sin API oficial ni descarga masiva abierta localizadas | **Solicitar autorización** para uso comercial. Mientras tanto, no incrustarla |
| **CIQUAL** (ANSES, Francia) | 3.185 alimentos, 67 componentes (edición 2020) **[S]**; hay edición posterior **[NV]** | Descarga gratuita; reutilización bajo "Licence Ouverte/Open Licence" (la versión exacta de la licencia hay que confirmarla en la ficha de data.gouv/recherche.data.gouv) **[S]** | **Base principal candidata**: amplia, estructurada, nombres en EN y FR. Requiere mapear nombres a español |
| **USDA FoodData Central** | Foundation, SR Legacy, Branded; centrada en EE. UU. | **CC0 / dominio público**; atribución solicitada, no obligatoria; API con clave data.gov **[V]** | Respaldo para alimentos que falten; **Branded** sin confirmar licencia igual **[NV]** |
| **Open Food Facts** | Productos envasados con etiqueta; cobertura por país variable (Carrefour España aparece como fuente) | ODbL (base) + DbCL (contenido) + CC BY-SA (imágenes) **[V]** | Productos de supermercado: ingredientes, alérgenos, trazas, Nutri-Score. Aislado (ver abajo) |

Fuentes: https://www.bedca.net/bdpub/UsoBD.pdf (PDF binario, resumen vía búsqueda) · https://www.bedca.net/bdpub/index.php · https://aesan.gob.es/va/datos-abiertos/alimentos-y-bebidas · https://www.anses.fr/en/node/125190 · https://zenodo.org/records/4770202 · https://fdc.nal.usda.gov/api-guide · https://openfoodfacts.github.io/openfoodfacts-server/api/tutorials/license-be-on-the-legal-side

**Implicaciones de la ODbL (Open Food Facts):**
- Uso comercial permitido con atribución. Si **usas públicamente una versión adaptada de la base** (o obras producidas a partir de ella), debes ofrecer **esa base adaptada** bajo ODbL; las imágenes CC BY-SA arrastran share-alike. El proyecto pide además enlazar a la ficha del producto y comparte la opinión de que quien no puede o no quiere devolver datos "no debería reutilizar" **[S]**. https://wiki.openfoodfacts.org/ODBL_License · https://wiki.openfoodfacts.org/Special:MobileDiff/15406
- **Diseño defensivo:** mantener los datos OFF en tablas separadas (`off_product`), sin fusionarlos con el catálogo propio, y enlazar por EAN. Las recetas y menús son "obra producida", no la base; aun así, si enriqueces/corriges la base OFF, devuélvelo a OFF. Mostrar atribución "Datos de Open Food Facts (ODbL)". Escribir a reuse@openfoodfacts.org con el caso de uso (lo piden). Asesoría legal recomendada.
- No usar imágenes de OFF salvo que acepten CC BY-SA (a menudo contienen marcas de terceros).

**Recomendación para España:** (1) CIQUAL como núcleo + USDA para huecos, con tabla de correspondencia a ingredientes canónicos en español; (2) iniciar a la vez la solicitud a AESAN/BEDCA: si conceden licencia, BEDCA pasa a ser fuente preferente para alimentos típicos españoles (jamón, chorizo, legumbres cocidas, aceite de oliva, pescados locales) por precisión; (3) guardar siempre `fuente`, `codigo_fuente` y `version` en cada valor nutricional, y valores **por 100 g comestible** más factor de rendimiento (crudo/cocinado). Contacto de BEDCA citado en documento antiguo: bedca.adm@gmail.com **[S, puede estar desfasado]**.

---

## 3. Alérgenos

### 3.1 Los 14 alérgenos (Reglamento (UE) 1169/2011, Anexo II) **[V]**

1. Cereales con gluten (trigo incl. espelta y khorasan, centeno, cebada, avena y variedades híbridas)
2. Crustáceos
3. Huevos
4. Pescado
5. Cacahuetes
6. Soja
7. Leche (incl. lactosa)
8. Frutos de cáscara (almendra, avellana, nuez, anacardo, pacana, nuez de Brasil, pistacho, macadamia)
9. Apio
10. Mostaza
11. Sésamo
12. Dióxido de azufre y sulfitos (> 10 mg/kg o 10 mg/l de SO2 total)
13. Altramuz
14. Moluscos

Con excepciones por derivados (p. ej. jarabes de glucosa a base de trigo, aceite de soja totalmente refinado, lactitol, gelatina de pescado como soporte de vitaminas...). Fuente: https://www.legislation.gov.uk/eur/2011/1169/annex/II (texto UE vigente al Brexit; contrastar con EUR-Lex consolidado) y AESAN https://www.aesan.gob.es/en/seguridad-alimentaria/informacion-alimentaria/etiquetado-sustancias

### 3.2 Normativa relevante

- Alimentos envasados: alérgenos resaltados en la lista de ingredientes (tipografía distinta); sin lista, "Contiene: X" **[S]**.
- **Alimentos no envasados** (restauración, venta a granel, venta a distancia): información de alérgenos obligatoria por escrito antes de la compra; en venta a distancia, antes de comprar y al entregar. Real Decreto 126/2015. https://www.boe.es/eli/es/rd/2015/02/27/126
- "Sin gluten" ≤ 20 mg/kg; "muy bajo en gluten" ≤ 100 mg/kg (avena, ≤ 20 mg/kg de gluten para "muy bajo"). Reglamento de Ejecución (UE) 828/2014. https://eur-lex.europa.eu/eli/reg/2014/828
- **Trazas / etiquetado precautorio ("puede contener")**: no está armonizado en la UE; es voluntario y sin umbrales legales; la Comisión publicó una Comunicación en 2017 sobre alérgenos del Anexo II (2017/C 428/01) cuyo contenido no pude revisar **[NV]**. Existen dosis de referencia científicas (VITAL, FAO/WHO ~ED05) y los Países Bajos preparan una norma basada en evaluación de riesgos **[S]**. Consecuencia: "puede contener" no es fiable ni como garantía ni como riesgo cuantificado; **tratarlo como alerta, no como dato exacto**. https://www.food.gov.uk/board-papers/precautionary-allergen-labelling-and-allergen-thresholds · https://www.fooddrinkeurope.eu/wp-content/uploads/2021/05/Precautionary-Allergen-Labelling.pdf

### 3.3 Modelo de datos

```
allergen (14 filas fijas: gluten, crustaceos, huevo, pescado, cacahuete, soja, leche,
          frutos_cascara, apio, mostaza, sesamo, sulfitos, altramuz, moluscos)
          + subtipos: gluten{trigo,centeno,cebada,avena}, frutos_cascara{almendra,...}

ingredient_allergen(ingredient_id, allergen_id, subtype?, level, source, note)
  level: CONTIENE | DERIVADO_EXENTO | NO_CONTIENE_CONFIRMADO | DESCONOCIDO

product_allergen(product_ean, allergen_id, level, source, as_of_date)
  level: CONTIENE | TRAZAS (puede contener) | NO_DECLARADO | DESCONOCIDO

recipe_allergen  (VISTA CALCULADA, no editable a mano)
  = unión sobre líneas de receta (peor caso entre ingredientes canónicos)
```

Reglas de diseño:
- **Peor caso por defecto**: ingrediente sin dato = `DESCONOCIDO` → para un usuario con ese alérgeno, la receta NO se marca como apta (se muestra como "revisar").
- Ingredientes **compuestos/procesados** (caldo, salsa de tomate frito, chorizo, pan, pasta, embutidos, curry, mostaza en vinagretas, vino y vinagre con sulfitos) se modelan como ingredientes con **lista propia de alérgenos probables** y se recomienda "comprueba etiqueta"; el ingrediente genérico "caldo de pollo" lleva apio por defecto.
- Alérgenos "ocultos" frecuentes en cocina española: apio (caldos, sofritos), sulfitos (vino, vinagre, frutos secos, conservas), gluten (rebozados, harina para espesar, embutidos), soja (embutidos, salsas), huevo (mayonesa, rebozados), pescado (anchoas, salsa Worcestershire), leche (en fiambres y panes). **[NV: lista de conocimiento general, validar con AESAN/AEPNAA]**
- Distinguir **alergia** (riesgo vital) de **intolerancia/preferencia**: la UI debe separar "evitar siempre (alergia)" de "evitar si es posible".
- Contaminación cruzada en casa: el modelo no la ve; avisarlo.
- Trazabilidad: guardar `source` y `as_of_date` en cada dato de producto; los fabricantes reformulan.

### 3.4 Responsabilidad y avisos (qué hacen otros)

Patrón de la competencia: los filtros se presentan como **ayuda de primera pasada** y la responsabilidad de comprobar etiquetas recae en el usuario (Mealime avisa en la lista de la compra de ingredientes que pueden contener el alérgeno; Tesco indica que no puede dar consejo de alergias y remite a la etiqueta; otras apps usan "AS IS" y "verifica siempre el envase"; Centr: las etiquetas de alergia no sustituyen la verificación personal) **[S]**. https://support.mealime.com/article/107-allergen-warnings · https://www.tesco.com/help/pages/online-grocery-faqs/meal-planner/the-meal-planner-is-showing-something-i-can-t-eat · https://help.centr.com/en-US/how-do-i-handle-food-allergies-3233647

Recomendaciones de diseño (no legales; **validar con abogado**):
- Nunca texto del tipo "apto para alérgicos" / "100 % seguro". Usar "No detectamos [alérgeno] en los ingredientes que conocemos".
- Aviso persistente y visible (no solo en términos) en la ficha de receta y en la lista de la compra, con "lee siempre la etiqueta del producto que compres".
- Aceptación explícita en el onboarding al marcar una alergia grave; botón "reportar error de alérgeno" con SLA y retirada rápida de recetas.
- Mostrar procedencia y fecha del dato de cada producto; marcar los productos sin información como "desconocido".
- Productos sustituibles en el súper: al mapear ingrediente → producto, filtrar por alérgenos del producto (OFF/etiqueta) y no mostrar productos con `TRAZAS` o `DESCONOCIDO` al usuario alérgico, o mostrarlos con aviso rojo.
- Si hay riesgo vital (anafilaxia) valorar un modo "estricto": solo recetas del catálogo con revisión humana doble y productos con alérgenos confirmados.
- Seguro de responsabilidad civil/producto y términos con limitación de responsabilidad (los límites no eximen en caso de dolo o negligencia grave según derecho de consumo **[NV]**).
- RGPD: alergias = datos de salud (categoría especial) **[NV]**.

---

## 4. Tipos de dieta como reglas

### 4.1 Arquitectura de reglas

Cada dieta es un **perfil declarativo** con cuatro tipos de regla, evaluados contra etiquetas del ingrediente canónico y valores nutricionales de la receta:

```
diet_profile {
  exclude_tags:   [carne, pescado, ...]          # duras sobre ingredientes (o grupos)
  exclude_allergens: [...]                        # duras
  nutrient_bounds: {carb_g_day:[min,max], ...}    # duras o blandas, por día/semana
  require/limit_meal_rules: {pescado_semana:[2,4]}# frecuencia semanal
  warnings: ["consultar médico..."]               # no bloquean, informan
}
```
Los perfiles se **combinan** (unión de exclusiones, intersección de rangos): "vegano + sin gluten + sin frutos de cáscara". Si la combinación deja < N recetas por franja, avisar al usuario en vez de devolver un menú pobre.

### 4.2 Tabla de dietas

| Dieta | Tipo de regla | Implementación | Cautelas |
|---|---|---|---|
| Vegetariana (ovolactovegetariana) | Exclusión por etiqueta | Sin carne, pescado, marisco; vigilar gelatina, caldos, cuajo, grasa animal, anchoa en salsas | Productos "ocultos": tag `deriva_animal` |
| Vegana | Exclusión | + sin huevo, lácteos, miel, gelatina | Vigilar B12, hierro, calcio, yodo: aviso informativo **[NV]** |
| Pescetariana, flexitariana | Exclusión parcial / cupo semanal | Carne ≤ n por semana | |
| Celíaca (sin gluten) | Alérgeno + producto | Excluir gluten (trigo, centeno, cebada, avena salvo certificada) y exigir productos con "sin gluten" ≤ 20 mg/kg | Contaminación cruzada; ingredientes procesados deben ser **producto con etiqueta**, no genérico. Nota: la celiaquía no es alergia pero la lógica es la misma |
| Sin lactosa | Alérgeno+tag | Distinguir lactosa (permite leche sin lactosa) de alergia a proteína de leche (excluye todo) | Dos perfiles distintos |
| Alergias (14) | Alérgenos | Sección 3 | |
| Low-FODMAP | Lista de ingredientes por fase/porción | Los datos fiables son de Monash (licencia propia; app y certificación de pago) **[S]** | **No prometer "low FODMAP"** sin datos con licencia; si no, ofrecer solo "evitar ajo/cebolla/legumbres..." como filtro genérico con aviso. https://www.monash.edu/monash-innovation/impact/licensing/low-fodmap |
| Keto | Rango de macros | Carbohidratos netos muy bajos por día (valores típicos 20-50 g **[NV]**), grasa alta | Dieta con contraindicaciones; aviso médico; no objetivo por defecto |
| Halal | Exclusión | Sin cerdo ni derivados (jamón, panceta, gelatina de cerdo), sin alcohol (vino, cerveza en cocción) | No se puede garantizar sacrificio halal ni certificación: "ingredientes compatibles, no certificado" |
| Kosher | Exclusión + reglas de combinación | Sin cerdo ni marisco; **no mezclar carne y lácteo** en la misma comida | Más complejo (utensilios, supervisión). Fase posterior; "compatible, no certificado" |
| Embarazo | Exclusión + avisos | Según AESAN: pescado 3-4 veces/sem sin pez espada/emperador, atún rojo, tiburón, lucio (mercurio); sin leche cruda ni quesos de leche cruda/frescos o pasta blanda no pasteurizados (listeria); carnes y pescados bien cocinados; sin crudos si no inmune a toxoplasmosis; moderar cafeína. https://www.aesan.gob.es/AECOSAN/web/para_el_consumidor/ampliacion/Consejos_Embarazo.htm · https://dsca.gob.es/sites/default/files/publicaciones/alimentacion-segura-embarazo-triptico.pdf **[S]** | Información, no consejo médico |
| Niños / bebés | Exclusión por edad + textura | Miel < 1 año (botulismo); frutos secos enteros por atragantamiento (edad límite varía por fuente: 3, 5 o 6 años **[S/NV]**); alimentación complementaria desde 6 meses (AEP). https://www.aeped.es/sites/default/files/documentos/recomendaciones_aep_sobre_alimentacio_n_complementaria_nov2018_v3_final.pdf | Raciones por edad; menores de 1 año fuera de alcance del MVP |
| Diabetes (tipo 2 / control glucémico) | Rangos de carbohidratos/comida + calidad | Distribución de hidratos por comida, limitar azúcares libres, fibra | **No** calcular dosis de insulina ni dar pauta médica; "consulta con tu equipo sanitario" |
| Hipertensión / bajo en sal; colesterol | Rango de sodio/grasa saturada | Rangos por día | Información |
| Objetivo de peso / calorías | Rango de energía | Energía diaria objetivo (p. ej. Mifflin-St Jeor **[NV: conocimiento general]**) ± tolerancia | Evitar dietas muy bajas; suelos de seguridad |

**Principio de producto:** dietas **de estilo de vida y exclusiones** → el producto las aplica; dietas **terapéuticas** (celiaquía, diabetes, embarazo, niños) → el producto filtra y avisa, **no prescribe**, y remite a profesional sanitario.

---

## 5. Modelado de ingredientes

### 5.1 Ingrediente canónico

```
ingredient {
  id, nombre_es, sinonimos[], categoria (verdura, legumbre, lacteo...),
  allergens[], diet_tags[] (vegano, halal_ok, fodmap_alto...),
  nutrition_ref {fuente, codigo, por_100g_comestible},
  unidad_base: g | ml | ud,
  densidad_g_ml?, peso_unidad_g? (1 huevo M, 1 diente de ajo, 1 cebolla mediana),
  rendimiento (crudo→cocinado, desperdicio comestible),
  conservacion {nevera_dias, despensa_dias, congelable},
  temporada_meses[] (si fresco), es_basico_despensa (sal, aceite, especias),
  cadena_sustituibles[]
}
```

### 5.2 Normalización de líneas de receta

- Cada línea guarda `cantidad` **canónica** (g, ml o ud) además del texto original: `{ingrediente_id, cantidad, unidad, texto_original, opcional, nota}`.
- Parser para texto libre ("2 cucharadas de aceite", "una pizca de sal", "1 cebolla mediana", "al gusto"): reglas + diccionario español de unidades (cucharada, cucharadita, vaso, taza, pizca, diente, rama, loncha, lata, bote) con conversión por ingrediente; "al gusto/una pizca" → cantidad nominal pequeña y sin impacto en compra. NLP existente es para inglés **[NV para español]**.
- Conversión volumen ↔ masa requiere **densidad por ingrediente** (aceite ≈ 0,92 g/ml; leche ≈ 1,03; harina ≈ 0,5-0,6 **[NV: valores orientativos; usar base de densidades FAO/INFOODS u otra con fuente]**). No convertir sin densidad: marcar la receta como "revisar".
- Crudo vs cocinado: guardar si la cantidad es en crudo (normal en listas de la compra) y el factor de cocción para nutrición (arroz, pasta y legumbres cambian mucho).
- Escalado por raciones lineal salvo excepciones (sal, especias, líquidos de cocción): campo `escala` opcional.

### 5.3 Mapeo a productos y envases

```
product { ean, cadena, nombre, marca, ingredient_id (mapeo), formato: {cantidad, unidad},
          precio, precio_unitario (€/kg|€/l|€/ud), alergenos, fecha_precio, ubicacion }
```
- Relación N:M ingrediente → productos; se selecciona un producto "de referencia" por ingrediente y cadena, con alternativas (marca blanca / marca / bio).
- **Cálculo de compra:** para cada ingrediente, `necesidad_total_semana` (suma de recetas escaladas, menos despensa) → elegir **combinación entera de envases** que cubra la necesidad al mínimo coste (mochila/cobertura; con 2-3 formatos por ingrediente es trivial y puede entrar en el MILP). Resto sobrante → alta en despensa con caducidad.
- Productos a granel/peso variable (fruta, carne, pescado): unidad continua con redondeo al paso mínimo de la tienda.
- Unidades de venta que no coinciden (docena de huevos, manojo, cabeza de ajos): `ud` con peso medio.

### 5.4 Precios de supermercado (punto crítico)

- **Mercadona** no tiene API oficial pública localizada; existen scrapers de terceros (Apify) que leen un endpoint de búsqueda público **[S]**; no hallé sus términos de uso **[NV]**. Scrapear y redistribuir precios puede chocar con ToS y con el derecho *sui generis* de bases de datos (ver 1.2). https://apify.com/abotapi/mercadona-es-scraper
- **Open Prices** (Open Food Facts): precios colaborativos, API REST, volcados diarios, **ODbL** (mismo share-alike), cobertura en España **[NV]** probablemente escasa. https://prices.openfoodfacts.org/api/docs · https://openfoodfacts.github.io/open-prices/guides/data/
- Los precios varían por **código postal/tienda** (los scrapers de Mercadona piden CP **[S]**).
- **Estrategia:** (1) MVP con **precios de referencia propios por categoría** (editoriales, por cesta, actualizados trimestralmente) + precios editables por el usuario; (2) explorar acuerdos/afiliación con cadenas o comparadores (vía API partner) en lugar de scraping; (3) si se scrapea, consulta legal previa, uso interno y mostrar un rango/estimación, no el precio exacto; (4) siempre texto "precio orientativo". Mostrar fecha del precio.

### 5.5 Despensa y sobras

- Despensa: `{ingrediente_id|producto, cantidad_restante, caduca, abierto?}`. Básicos (sal, aceite, especias, harina) = "se asume que hay" con interruptor por usuario.
- El optimizador resta la despensa de la necesidad (coste 0 por lo ya comprado) y **prioriza consumir lo que caduca** (bonus por usar ingredientes con caducidad próxima).
- Sobras: recetas con `raciones` > comensales generan `leftover` programable en la comida/cena siguiente o congelable; no duplicar la compra.

---

## 6. Generación de menús

### 6.1 Enfoques en la literatura

- **Programación lineal/entera**: el "problema de la dieta" (Stigler) y su extensión a menús; Sklan y Dariel (1993) con programación entera mixta tratando alimentos como unidades enteras y restringiendo a combinaciones que parecen platos reales; el LP puro tiene problemas con variedad y aceptabilidad cultural. https://cambridge.org/core/journals/british-journal-of-nutrition/article/recipebased-dietplanning-modelling-system/A582EB0B7B33754C4EEE25A6FCCE446F · https://pmc.ncbi.nlm.nih.gov/articles/PMC7677360
- **ILP binario sobre platos concretos × días** para menús escolares/residencias (Frontiers 2020) **[S]**. https://www.frontiersin.org/journals/nutrition/articles/10.3389/fnut.2020.562833/pdf
- MILP para menús diarios en comedores (Brasil), y modelo con **tamaños de envase discretos** para reducir desperdicio doméstico (Wageningen); MILP de selección de recetas y productos para una empresa de supermercado (TU Delft); ILP binario para 15 semanas de recetas minimizando coste (arXiv 2025) **[S]**. https://bmcnutr.biomedcentral.com:443/counter/pdf/10.1186/s40795-023-00705-0.pdf · https://edepot.wur.nl/653807 · https://repository.tudelft.nl/file/File_787340bd-711c-4950-9097-d173241b0250 · https://web3.arxiv.org/pdf/2511.18483
- Lo menos resuelto es **variedad y aceptabilidad**: se resuelve mejor con un catálogo curado de platos reales (sección 1.5) que con alimentos sueltos.
- Alternativas: satisfacción de restricciones (CSP/CP-SAT), metaheurísticas (algoritmos genéticos, recocido simulado, búsqueda tabú), **LLM** (generación directa, muy flexible pero sin garantías). Para producto con restricciones duras de seguridad, **optimizador exacto + validación determinista**.

### 6.2 Formulación recomendada

**Variables**
- `x[r,d,m] ∈ {0,1}`: la receta `r` se sirve el día `d` en la franja `m` (desayuno/comida/cena); solo para recetas compatibles con la franja y que pasan los filtros duros.
- `p[i] ∈ ℤ≥0`: nº de envases del producto de referencia del ingrediente `i`; `u[i] ∈ {0,1}`: ingrediente `i` se usa esta semana.
- `cook[r,d]` y `leftover[r,d,m]` para batch cooking (cocinar una vez, comer varias).

**Restricciones duras**
1. Filtrado previo (fuera del solver): alérgenos, dietas, recetas bloqueadas por el usuario, equipamiento y tiempo máximo.
2. Un plato por hueco: `Σ_r x[r,d,m] = 1` (más huecos fijos/bloqueados por el usuario o "comida fuera").
3. Nutrición diaria con rangos (energía, proteína, fibra, sodio, grasas saturadas...) y **también semanal** (pesos más laxos por día, estrictos en la media semanal).
4. Presupuesto: `Σ precio_envase[i]·p[i] ≤ presupuesto` (o término de coste en el objetivo si el presupuesto es "orientativo").
5. Cobertura: `Σ_{r,d,m} cantidad[r,i]·x[r,d,m] ≤ tamaño_envase[i]·p[i] + despensa[i]`.
6. Variedad: cada receta ≤ 1 vez/semana (salvo batch); misma proteína principal ≤ k veces; pescado ≥ a/semana, legumbres ≥ b/semana (guías); no repetir el mismo estilo en comida y cena del mismo día.
7. Tiempo: suma de `tiempo_activo` por día ≤ límite del usuario (más bajo entre semana); platos "largos" solo en días marcados.
8. Batch cooking: una receta con `raciones` ≥ 2·comensales puede ocupar varios huecos con un único coste de compra y de preparación.

**Objetivo (ponderado, pesos configurables)**
`min  w_coste · coste_compra + w_var · penalización_repetición − w_reuso · reutilización_ingredientes − w_temp · bonus_temporada − w_pref · afinidad_usuario + w_desp · sobrante_esperado − w_cad · uso_caducidad_próxima`
- **Reutilización**: `u[i]` con `Σ x·uso ≤ M·u[i]` y penalizar `Σ u[i]` (menos ingredientes distintos = menos compra y menos desperdicio); alternativa: bonus por pares de recetas que comparten ingredientes perecederos.
- **Temporada**: bonus por receta = media ponderada de sus ingredientes frescos en temporada ese mes (tabla `temporada_meses`).
- **Preferencias**: "me gusta/no me gusta/favoritos" como puntuación; los "no me gusta" son duros.

**Tamaño del problema:** unas 300 recetas × 21 huecos ≈ 6.300 binarias, tras filtrar bastante menos; razonable para MILP/CP en segundos. Si falla (infeasible), relajar restricciones por orden de prioridad y **explicar al usuario cuáles** ("no cabe en 40 €/semana con esta dieta; subir a 52 €").

### 6.3 Capas del sistema

1. **Filtro determinista** de seguridad (alérgenos/dietas/exclusiones) → conjunto candidato. Nada de esto pasa por LLM.
2. **Optimizador** (MILP o CP-SAT) → menú de la semana.
3. **Heurística de respaldo** (greedy por hueco + búsqueda local/swap, con las mismas funciones de coste) para respuesta instantánea y para regenerar un solo día ("cambia este plato") sin resolver todo.
4. **Post-validación** independiente (recalcular alérgenos, nutrición, presupuesto sobre el menú final) antes de mostrarlo.
5. **LLM opcional**: explicar el menú en lenguaje natural, proponer sustituciones (validadas luego por reglas), interpretar peticiones ("quiero algo ligero el jueves") convertidas a restricciones estructuradas.

### 6.4 Estacionalidad

- Fuente oficial: MAPA, calendario de frutas y verduras de temporada, y su calendario de siembra/recolección/comercialización por provincia (2014-2016, publicado 2021, según Maldita) **[S]**; la UE también publica calendario; OCU lo resume. Ojo: tomate y otros se cultivan en invernadero casi todo el año **[S]**. https://www.mapa.gob.es/es/alimentacion/temas/fruta-verdura-temporada · https://servicio.mapa.gob.es/es/alimentacion/temas/desperdicio/12calendario_frutas_completo_tcm30-623768.pdf · https://agriculture.ec.europa.eu/farming/crop-productions-and-plant-based-products/fruit-and-vegetables/fruit-and-vegetables-calendar_es · https://www.ocu.org/calendario-frutas-verduras · https://maldita.es/malditodato/20250218/consulta-frutas-verduras-temporada/
- **Estrategia:** tabla propia `ingrediente × mes` con valores {pleno, parcial, fuera} para ~80-100 frescos, elaborada a partir del MAPA y revisada editorialmente (la licencia de reutilización de los PDFs del MAPA no verificada **[NV]**; los hechos de temporada en sí no están protegidos, la tabla propia es obra original). La temporada es un **término blando** (bonus/penalización suave), nunca duro, y también justifica precio más bajo.

### 6.5 Solvers y librerías

| Opción | Licencia | Lenguajes | Notas |
|---|---|---|---|
| **HiGHS** vía `highs` (npm, WASM) | Envoltorio MIT; HiGHS MIT **[S]** | JS/TS (Node y navegador; en navegador hay que apuntar `locateFile` al .wasm) | LP/MIP de calidad, sin dependencias nativas; mantenimiento: última publicación reciente pero repo con último push dic. 2024 en un índice **[S]**. https://www.npmjs.com/package/highs · https://github.com/lovasoa/highs-js |
| **OR-Tools CP-SAT** | Apache 2.0 **[S]** | Python, C++, Java, .NET; WebAssembly mencionado por Google pero **no hallé paquete JS oficial** **[NV]** | Muy bueno en restricciones combinatorias (variedad, ventanas, lógica); variables enteras (escalar costes a céntimos). https://github.com/google/or-tools · https://developers.google.com/optimization |
| `glpk.js` | GLPK es GPL **[NV]** | JS | Evitar si el código es cerrado |
| `lp-model` (npm) | No verificado | JS | Capa de modelado sobre solvers; **[NV]** |
| Heurísticas propias | n/a | cualquiera | Greedy + swap local o recocido simulado; sin dependencias |

**Recomendación:** si el backend es Node/TS: **HiGHS-WASM** para el MILP principal (o en Edge/servidor) y heurística propia de respaldo. Si se necesitan muchas restricciones lógicas de variedad/orden o se prevé crecimiento: microservicio Python con **CP-SAT**. Prototipar en Python primero para validar pesos, luego decidir.

### 6.6 Presupuesto, nutrición y variedad: cómo equilibrarlos

- Modo por defecto: **presupuesto = restricción dura** (el usuario fija un tope semanal), nutrición = rangos duros mínimos de seguridad + objetivos blandos, variedad y temporada = objetivo.
- Mostrar el **frente de Pareto simple** al usuario: "más barato", "equilibrado", "más variado" = tres juegos de pesos, no un slider de 8 parámetros.
- Lección de la literatura: minimizar solo el coste produce menús monótonos y poco aceptables; **la variedad y la aceptabilidad hay que codificarlas explícitamente** y partir de platos reales **[S]**.
- Batch cooking: marcar recetas "base" (legumbres, caldos, salsas, arroz) que alimentan varias comidas; el coste de tiempo se imputa una vez.
- Reproducibilidad: guardar semilla, pesos y versión del catálogo con cada menú generado para depurar y auditar.

---

## 7. Siguientes pasos sugeridos

1. Solicitar por escrito la autorización de uso comercial a AESAN/BEDCA y confirmar la versión exacta de la Licence Ouverte de CIQUAL.
2. Definir el esquema de ingrediente canónico y las 14 columnas de alérgenos; cargar CIQUAL y mapear ~400 ingredientes españoles básicos.
3. Escribir las primeras 50 recetas con el pipeline (sección 1.5) y tests de coherencia de alérgenos.
4. Prototipo del optimizador en Python/CP-SAT o HiGHS con 50-100 recetas; medir tiempo y calidad con 5 perfiles de usuario (omnívoro, vegano, celíaco, presupuesto ajustado, embarazo).
5. Consulta jurídica: precios de supermercados, ODbL, avisos de alérgenos, RGPD (datos de salud/creencias).
6. Decidir estrategia de precios (categoría propia vs acuerdos) antes de construir la lista de la compra con precios reales.

---

## Lista de puntos no verificados (resumen)

- Nº de alimentos de BEDCA; existencia de API/descarga abierta; vigencia de su documento de condiciones (v1.0) y del correo de contacto.
- Versión exacta de la Licence Ouverte de CIQUAL y edición más reciente.
- Licencia de la parte "Branded" de USDA FDC.
- Contenido de la Comunicación de la Comisión de 2017 sobre alérgenos y estado actual del etiquetado precautorio en la UE.
- ToS de Mercadona y otras cadenas; cobertura de Open Prices en España.
- Licencia de `ingredient-parser-nlp`, de `lp-model` y de `glpk.js`; existencia de un paquete JS oficial de CP-SAT.
- Licencia de reutilización de los PDFs/datos de temporada del MAPA.
- Edades límite de frutos secos enteros en niños (varían entre fuentes).
- Valores de densidad, pesos por unidad y umbrales keto (conocimiento general, a contrastar con fuente).
- Análisis jurídico UE sobre derechos de autor en recetas y sobre RGPD art. 9 para este caso.
