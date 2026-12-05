# 02 - Precios reales de supermercados en España: fuentes, legalidad y estrategia

Fecha de la investigación: 2026-12-05. Solo investigación web (documentación y páginas públicas); no se ha hecho scraping ni se han llamado APIs de supermercados.

Leyenda: **[V]** verificado en la fuente citada; **[S]** dicho por una fuente secundaria (blog, ficha de Apify, noticia); **[NV]** no verificado, es conocimiento previo o inferencia y hay que comprobarlo antes de decidir.

> Esto no es asesoría jurídica. Antes de publicar la app con precios de terceros, que lo revise un abogado de propiedad intelectual / digital.

---

## 1. Resumen ejecutivo

1. **Ningún supermercado español grande ofrece API pública ni feed abierto de precios** [S: no aparece nada en ninguna búsqueda; los proyectos existentes dicen todos que Mercadona "no tiene API oficial"].
2. Lo que hay son **endpoints internos no documentados** de las tiendas online (Mercadona es el único con ecosistema open-source real) y **scrapers de pago en Apify**. Todo depende de la web de cada cadena, puede romperse sin aviso y su uso choca con robots.txt y/o condiciones de uso.
3. **El precio depende de la zona/almacén/tienda** en Mercadona (por código postal -> almacén) y probablemente en Carrefour y Alcampo (tienda). Hay que tratar el precio como `(producto, cadena, zona)`.
4. **No hay fuente abierta con cobertura útil**: Open Prices tiene solo ~1.200 precios de España; los datos oficiales (Consumo, INE) no son precios por producto/cadena; OCU es de pago y no reutilizable.
5. **Legalmente**: un precio suelto es un hecho (no protegible), pero extraer y reutilizar de forma sistemática una parte sustancial de un catálogo puede chocar con el derecho sui generis sobre bases de datos y, sobre todo, con las condiciones de uso (contractual) y la competencia desleal. El riesgo se dispara si se **redistribuye públicamente** el catálogo; baja mucho con uso mínimo, de baja frecuencia, solo de los productos necesarios, con enlace a la tienda.
6. **Recomendación v1**: catálogo canónico de ingredientes (no de marcas) + job diario de baja frecuencia sobre un conjunto pequeño de productos por cadena (empezando por Mercadona, Carrefour, Dia, Alcampo), mostrados como "precio orientativo comprobado el DD/MM", en paralelo a pedir autorización/licencia a las cadenas o a un agregador, y con crowdsourcing de tickets como vía a medio plazo. Detalle en la sección 7.

---

## 2. Por cadena

| Cadena | Tienda online de alimentación | API oficial | Acceso no oficial conocido | ¿Precio depende de zona? | EAN disponible | Anti-bot / notas |
|---|---|---|---|---|---|---|
| **Mercadona** | Sí, tienda.mercadona.es; hay que dar código postal para ver catálogo [S] | No | Sí, API JSON interna `tienda.mercadona.es/api/...` usada por varios clientes OSS [S] | **Sí**: el CP selecciona almacén (`mad1`, `mad3`, `vlc1`...) y define catálogo, disponibilidad y precio [V Apify] | Solo en la ficha de detalle del producto [V Apify] | Pocos bloqueos reportados; ver nota robots.txt abajo |
| **Carrefour** | Sí, carrefour.es (supermercado) | No (solo API de marketplace para vendedores, OAuth) [S] | Solo scraping HTML | Probable: su FAQ dice que el precio puede variar entre centros [S]; no verificado a nivel de CP | Sí, campo `ean` en la ficha [S Apify] | **Muro anti-bot agresivo**: rechaza datacenter, hace falta proxy residencial [S Apify]; Cloudflare [S] |
| **Dia** | Sí, dia.es | No | Scraping HTML / endpoints internos (no documentados) [S] | Según Apify "no está geobloqueado" [S]; no verificado | **No** (ids internos) [S Apify] | Sin datos concretos |
| **Alcampo** | Sí, compraonline.alcampo.es; montada sobre **Ocado Smart Platform** [V Ocado] | No | Scraping; existen scrapers de pago [S] | **Sí, por tienda/centro** (eliges tu Alcampo) [S] | [NV] | Sin datos |
| **Lidl** | **No hay super online propio**. Alimentación solo vía terceros (p. ej. Lola Market, precios = tienda) en algunas ciudades [S Alimarket]; su web propia es de bazar/no alimentación [S] | No | Folleto semanal en PDF/web (no estructurado) | Precios nacionales de tienda, no por zona [NV] | n/a | Sin tienda online no hay catálogo scrapeable de alimentación |
| **Aldi** | **No** hay compra online general de alimentación; piloto con Glovo (Barcelona) [S] | No | Solo folleto | [NV] | n/a | Cubierto por Findit "online" [S] (revisar qué parte) |
| **Eroski** | Sí (tienda online propia) [NV] | No | Scraping; lo cubre Findit [S] | [NV] | [NV] | [NV] |
| **Consum** | Sí (tienda online propia, zona levantina) [NV] | No | Scraping; lo cubre Findit [S] | [NV] | [NV] | [NV] |
| **El Corte Inglés / Hipercor** | Sí (supermercado ECI) [NV] | No | Scraping; lo cubre Findit [S] | [NV] | [NV] | [NV] |
| **BM, Bonpreu/Esclat, Gadis** | Tienen tienda online regional [NV]; Bon Preu es socio de Ocado [S] pero no se confirma que su web sea Ocado | No | [NV] | [NV] | [NV] | Cobertura regional; dejar para fase 3 |

Observaciones:

- **Mercadona (el que más interesa).** Fuentes: cliente Python `mercapy` envuelve las "storefront APIs públicas, no documentadas, que pueden cambiar sin aviso" y resuelve almacén desde el CP con una petición [V: https://github.com/jtayped/mercapy]; otro cliente documenta `POST /api/postal-codes/actions/change-pc/` que devuelve el almacén en la cabecera `x-customer-wh` [S: https://mintlify.wiki/ivorpad/mercadona-cli/configuration/warehouse-location]; el cliente Elixir `merca_ex` usa base `https://tienda.mercadona.es/api`, `GET /products/{id}/` y un índice Algolia por almacén `products_prod_{almacen}_es` [S: https://readme.hex.pm/merca_ex/0.1.0]. Los scrapers de pago indican que dan `unitPrice` (precio de referencia €/kg-l-ud tal cual lo devuelve la web), `packageSize`, `previousPrice` solo si hay precio anterior, y EAN/marca solo con detalle [V: https://apify.com/abotapi/mercadona-es-scraper].
- **robots.txt de Mercadona.** Según una lectura de `tienda.mercadona.es/robots.txt`, solo permite la home, `/product*`, `/sitemap.xml` y **bloquea `/api` y el resto** [S: resumen automático de https://tienda.mercadona.es/robots.txt; **comprobar a mano el archivo real**]. Si es así, usar `/api` incumple la señal de robots.txt (aunque robots.txt no es ley, pesa como prueba de mala fe/ausencia de autorización, ver sección 5). Las páginas `/product/<id>` sí estarían permitidas, pero sirven el dato renderizado por JS.
- **Condiciones de uso**: no he podido localizar el texto de condiciones de uso de tienda.mercadona.es ni el aviso legal de Carrefour (403). [NV] Hay que leerlos a mano cadena por cadena y guardar copia fechada.
- **Lidl y Aldi**: la ausencia de tienda online de alimentación significa que **no hay precios online de alimentación que consultar**; la única fuente es el folleto y el precio en tienda (candidato a crowdsourcing por ticket/foto). Findit sí dice cubrir Aldi [V: https://finditapp.es/como-funciona] (probablemente productos de la web/bazar o folleto; [NV]).

---

## 3. Proyectos open-source y scrapers existentes

| Proyecto | Qué hace / cómo obtiene los datos | Licencia | Mantenimiento | Utilidad |
|---|---|---|---|---|
| **jtayped/mercapy** (Python, pip) https://github.com/jtayped/mercapy | Cliente de las APIs internas de Mercadona; `from_postal_code("28001")` resuelve almacén; `get_categories`, `search_products`, `get_product` | MIT [V] | 113 commits, 8 estrellas; fecha de último commit [NV] | La mejor referencia para entender la API de Mercadona |
| **m0wer/mercaapi** (Python) https://awesome.ecosyste.ms/projects/github.com%2Fm0wer%2Fmercaapi | "API no oficial de Mercadona con información nutricional e historial de precios" | MIT [S] | [NV] (sincronizado "hace 2 meses" en un espejo) | Idea de guardar historial |
| **ivorpad/mercadona-cli** (Go) (docs: https://mintlify.wiki/ivorpad/mercadona-cli/configuration/warehouse-location) | CLI para buscar productos, ver precios y montar cesta; usa warehouse por CP | [NV] | [NV] | Referencia del flujo CP -> almacén |
| **vgvr0/Supermarket-Mercadona-Scraper** (Python, Selenium+BeautifulSoup) https://github.com/topics/mercadona-scraping | Scraping de la web renderizada | [NV] | [NV] | Poco útil (Selenium, frágil) |
| **scraping-inflation** (npm) https://www.npmjs.com/package/scraping-inflation | Funciones para Mercadona, Carrefour y Dia; devuelve array JSON de productos | [NV] | [NV] | Referencia para Carrefour/Dia |
| **merca_ex** (Elixir) https://readme.hex.pm/merca_ex/0.1.0 | Cliente no oficial de la API + búsqueda Algolia | [NV] | [NV] | Referencia técnica |
| **Precio al Plato** https://github.com/precio-al-plato | App de compra con IA; OCR de tickets + comparación; Alcampo, Carrefour, Mercadona; Dia, Eroski, Hipercor, ECI, Ahorramas, Lidl "en desarrollo" | Inconsistente (README: MIT; sección licencia: CC BY-NC-ND 4.0) [V] | Último update 1-feb-2024, 0 estrellas [V] | Idea afín (ticket + OCR) pero abandonado; no reutilizable |
| **Actores Apify** (alnitak, zaiq, abotapi, igolaizola, studio-amba: Mercadona, Carrefour, Dia, Alcampo) https://apify.com/abotapi/mercadona-es-scraper , https://apify.com/abotapi/carrefour-es-scraper.md , https://apify.com/studio-amba/dia-es-scraper | Scrapers de pago por uso (aprox. 0,30-2 USD por 1.000 resultados [S]); aceptan CP (Mercadona), proxy residencial (Carrefour) | Propietaria | Varios, uno "en mantenimiento" [S] | Opción "comprar en vez de construir"; aun así sigues siendo tú quien usa los datos (riesgo legal no desaparece) |
| **Datasets Zenodo** (Dia abril 2021, leche Dia/Carrefour, licores) https://zenodo.org/record/4675690 | Snapshots puntuales | [NV] | Estáticos | Solo para pruebas / histórico |
| **TFG UB 2024 (scanner data e IPC)** https://diposit.ub.edu/dspace/bitstream/2445/221688/1/TFG-EST_Ortun%cc%83o_2024.pdf | Incluye función Python para extraer precios Carrefour, Dia y Mercadona | Académico | - | Solo referencia |

Conclusión: **ninguno es una solución lista y mantenida**. Mercadona tiene buen soporte comunitario; Carrefour/Dia/Alcampo dependen de scrapers HTML frágiles o de pago.

Comparadores comerciales ya existentes (no open-source): **Findit** (Kodify Technologies SL; nace en la Universidad de Alicante 2022) "programas automáticos recorren catálogos públicos" de Mercadona, Carrefour, Dia, Alcampo, Consum, Eroski, Aldi, Ahorramas, El Corte Inglés y otros, con actualización diaria en la mayoría de cadenas, historial de precios y €/kg; no menciona API ni licencia de datos [V: https://finditapp.es/como-funciona]. **SoySuper** (Madrid; escaneo de códigos de barras, entre 4 y 9 supermercados según la fuente) [S: https://www.producthunt.com/products/soysuper/launches]. **POY.es** actualiza semanalmente 11 cadenas [S]. Es decir: el modelo "scrapear catálogos públicos y comparar" ya lo hacen empresas en España a diario sin (hasta donde consta) litigios públicos [NV: no he buscado litigios a fondo].

---

## 4. Fuentes de terceros y datos oficiales

| Fuente | Qué ofrece | ¿Reutilizable? |
|---|---|---|
| **Open Prices (Open Food Facts)** https://prices.openfoodfacts.org , docs https://openfoodfacts.github.io/open-prices | Base colaborativa de precios con prueba (ticket o foto de etiqueta). API REST, dumps JSONL diarios y dataset Parquet en Hugging Face. Lectura sin cuenta, escritura con cuenta. Pipeline de extracción con Gemini / Cloud Vision / PaddleOCR | **Licencia ODbL 1.0** (hay que citar y compartir bajo la misma licencia lo derivado) e imágenes CC-BY-SA 4.0 [V]. **Cobertura España mínima**: ~1.224 precios de ~353.554 totales (≈0,3 %) según consulta a la API con filtro de país ES [V parcial: filtro `location__osm_address_country_code=ES`; el primer registro global es de Francia]. Útil como **destino/origen para crowdsourcing**, no como fuente única. La copyleft de ODbL obliga a pensar si mezclarla con datos propios |
| **Findit / SoySuper / POY.es** | Comparadores B2C | Sin API pública conocida [V Findit no la menciona]. Opción: **contactar** (https://finditapp.es/contacto) para licencia/API de datos |
| **Ministerio de Consumo / datos.gob.es** | Existe una *solicitud* de datos "precios diarios actualizados de los supermercados" en datos.gob.es; una respuesta indica que **no es competencia de Consumo/AESAN** y no hay dataset [S: https://datos.gob.es/es/solicitud-de-datos/precios-diarios-actualizados-de-los-supermercados] | No hay dato |
| **INE (IPC)** | Índices, no precios por producto/cadena | Solo para tendencias/estimaciones agregadas |
| **Observatorio de Precios de la Distribución Comercial** (Industria/Mercasa) | Descrito en doc de 2009; no consta que siga activo [S] | No |
| **OCU** (Cesta OCU, estudio anual de supermercados: 1.108 tiendas, 65 localidades, 26 online [S]) https://www.ocu.org/consumo-familia/supermercados/informe/cadenas-mas-baratas | Ranking de cadenas más baratas por ciudad | No es dato abierto; solo citable como contexto de marketing ("la cadena más barata de media") |
| **Banco de España DT 2417** https://repositorio.bde.es/bitstream/123456789/36652/4/dt2417e.pdf | Estudio con precios diarios online de un super (~10.000 productos); no se publica el dato [NV] | No |

---

## 5. Marco legal (UE / España)

### 5.1 Qué protege qué

| Figura | Qué dice | Aplicación a precios de supermercado |
|---|---|---|
| **Precio individual** | Es un dato/hecho; no hay derecho de autor sobre él | Copiar el precio de un producto no infringe por sí |
| **Derecho sui generis sobre bases de datos** (Directiva 96/9/CE art. 7; en España TRLPI arts. 133-137) [NV: citado de memoria] | El fabricante de una BD con **inversión sustancial** en obtener, verificar o presentar su contenido puede prohibir la extracción/reutilización de **toda o una parte sustancial** (valorada cualitativa o cuantitativamente), y la extracción **repetida y sistemática de partes no sustanciales** que equivalga a una parte sustancial | Un catálogo completo con precios de una cadena puede ser BD protegida. Scrapear catálogo entero + republicarlo = riesgo alto. Consultar pocos cientos de productos concretos para un cálculo personal = riesgo bajo. Nota (jurisprudencia TJUE sobre inversión en *crear* datos, p. ej. BHB v William Hill) [NV]: la inversión en generar los precios (fijarlos) no cuenta, solo la de obtener/verificar/presentar |
| **Ryanair v PR Aviation (TJUE C-30/14, 15-ene-2015)** | Si una BD **no** está protegida ni por derecho de autor ni por sui generis, la Directiva 96/9 no se aplica (tampoco su art. 15 que anula cláusulas contractuales contrarias); el titular puede **restringir por contrato** su uso con los límites del derecho nacional [V parcial: resúmenes de https://legalblogs.wolterskluwer.com/copyright-blog/ryanair-ltd-v-pr-aviation-bv-contracts-rights-and-users-in-a-low-cost-database-law/ y texto en https://inenuitvoer.sdu.nl/content/CELEX-62014CJ0030-ENG ; no he leído los apartados dispositivos] | Consecuencia práctica: las **condiciones de uso** de la web de la cadena pueden prohibir scraping y ser exigibles aunque no haya sui generis, **si las aceptaste** (clickwrap/uso de la cuenta). Con navegación anónima la aceptación es discutible |
| **Ryanair v Atrápalo (STS 572/2012, 9-oct-2012)** | El Supremo resolvió en España el conflicto iniciado en 2008; instancias previas (Mercantil nº 2 Barcelona 2009, AP Barcelona sec. 15, 2009) rechazaron la competencia desleal en el caso Atrápalo [S: https://vlex.es/vid/desleal-ryanair-atrapalo-as-411388894 , https://www.legaltoday.com/practica-juridica/derecho-civil/nuevas-tecnologias-civil/ryanair-pierde-su-batalla-legal-frente-a-las-agencias-de-viajes-online-2013-01-14/ ] | Precedente **favorable a intermediarios/comparadores** pero muy dependiente del caso (precios de vuelos, agencias, competencia desleal); no garantiza nada para un supermercado [NV: no he leído la sentencia]. Hay otro litigio Ryanair v. Rumbo (Mercantil 1 Madrid, denigración) [S] |
| **Competencia desleal (Ley 3/1991, arts. 4, 11-14)** [NV] | Aprovechamiento del esfuerzo ajeno, actos de confusión, denigración | Riesgo si pareces la web de la cadena o presentas sus precios de forma engañosa/desactualizada. Mitiga: mostrar fecha, enlazar a la fuente, avisar de que el precio es orientativo |
| **Minería de textos y datos (Directiva 2019/790, art. 4; España RDL 24/2021 art. 67)** [S: https://www.cuatrecasas.com/es/portugal/articulo/ue-transposicion-de-la-directiva-ue-2019-790-i] | Permite TDM con acceso lícito salvo **reserva expresa** (en formato legible por máquina) del titular; en España hay debate sobre uso comercial | Protege derechos de autor sobre obras, no resuelve sui generis ni contratos. Un robots.txt bloqueando `/api` equivale a una reserva legible por máquina [NV: interpretación] |
| **robots.txt** | No es ley, pero es señal de falta de autorización y se usa como prueba | Respetarlo reduce riesgo; ignorarlo lo aumenta |
| **RGPD** | Los precios no son datos personales | **Sí aplica a crowdsourcing de tickets**: un ticket puede llevar nombre, últimos dígitos de tarjeta, nº de cliente/tarjeta de fidelización, fecha y tienda (hábitos). Requiere base jurídica, minimización, recortar/anonimizar antes de guardar (Open Prices usa PaddleOCR+LLM para anonimizar recibos [S: https://openfoodfacts.github.io/open-prices/topics/ai/]) |
| **Acceso a sistemas / seguridad** | Saltarse medidas técnicas (Cloudflare, captchas, login) o usar credenciales ajenas | Evitar; no eludir muros anti-bot; no usar cuentas de terceros |

### 5.2 Enfoques ordenados de menor a mayor riesgo

| Enfoque | Riesgo | Comentario |
|---|---|---|
| A. **Precios aportados por el usuario** (ticket/foto de etiqueta/código de barras + precio) | Bajo (con RGPD resuelto) | Datos del usuario, no extraídos de la web. Escala lenta. Cobertura Lidl/Aldi/tienda física |
| B. **Acuerdo/licencia** con cadena, con un agregador (Findit, etc.) o con un proveedor de datos | Bajo | Es lo único realmente "limpio" para uso público |
| C. **Scraping propio de baja frecuencia**, solo de los productos de tu catálogo canónico (cientos, no todo el catálogo), 1 petición/s, User-Agent identificable, respetando robots.txt, sin eludir bot-walls, guardando solo precio+id+URL+fecha, sin copiar imágenes/descripciones, **para cálculos de la propia app** | Medio-bajo | No extraes "parte sustancial"; sí hay riesgo contractual/ToS. Defendible, no inmune |
| D. **Scraping de catálogo completo y redistribución** (API/datos abiertos públicos de precios de las cadenas) | Alto | Es exactamente la "reutilización" del art. 7 y la actividad más expuesta |
| E. **Comprar a Apify/terceros** | Medio | Externalizas la operación técnica, no la responsabilidad de uso |

---

## 6. Problemas prácticos

| Tema | Problema | Cómo atacarlo |
|---|---|---|
| **Matching entre cadenas** | EAN/GTIN solo en Mercadona (en detalle) y Carrefour; **Dia no expone EAN** [S]; el resto [NV]. Además, **marca blanca** (Hacendado, Dia, Carrefour...) tiene EAN distintos por cadena aunque sea "lo mismo" | Para un planificador de menús, no hacer matching por marca/EAN: usar **catálogo canónico de ingredientes** ("leche entera 1 L", "huevos M docena", "arroz redondo") y para cada cadena el/los productos candidatos mapeados a mano o asistido, con un nivel de calidad (marca blanca / marca) |
| **Precio por unidad** | Cada web da su €/kg-l-ud (Mercadona devuelve `unitPrice` tal cual [V]). Packs (x6, multipack), productos al peso (fruta/carne) con peso variable | Normalizar todo a €/kg, €/l o €/ud con unidad base; guardar `packageSize`; calcular coste por **cantidad necesaria en la receta** y también **coste de lo que realmente hay que comprar** (compras el pack entero) |
| **Ofertas** | `previousPrice` solo si la web lo marca [V]; promos tipo "2ª unidad al 50 %", cupones/tarjeta de fidelidad (solo clientes) | v1: guardar precio vigente + flag oferta; no mezclar precios con tarjeta |
| **Zona** | Mercadona por almacén (CP), Alcampo por tienda, Carrefour posible por centro | Guardar `zona` en cada precio; v1: pedir CP al usuario o usar 2-3 zonas "tipo" (p. ej. Madrid, Barcelona, Valencia, Sevilla) |
| **Frecuencia** | Findit actualiza a diario la mayoría [V]. Precios de alimentación cambian poco; ofertas semanales | Diaria o semanal, con jitter; refrescar bajo demanda solo los productos de listas activas con caché de 24 h |
| **Anti-bot** | Carrefour: "muro agresivo", rechaza datacenter, necesita proxy residencial [S]. Eludirlo agrava riesgo legal y coste | No eludir; si no se puede acceder sin eludir, esa cadena pasa a modo crowdsourcing / licencia |
| **Fragilidad** | APIs/HTML internos cambian sin aviso; actor Apify "en mantenimiento" [S] | Capa de adaptadores por cadena + tests de contrato + alarma si falla; mostrar "precio no disponible" antes que uno viejo |
| **Frescura y honestidad** | Precio online ≠ precio en tienda física [V Findit lo avisa] | Etiquetar "precio online" / "tienda", fecha de comprobación y zona |

---

## 7. Recomendación

### v1 (realista y defendible)

1. **Modelo de datos**: `Ingrediente canónico` -> `Producto-cadena` (cadena, id interno, URL, nombre, tamaño, EAN si existe) -> `Precio` (valor, €/unidad base, oferta, zona, fecha, fuente: scraper/usuario/licencia).
2. **Cadenas v1**: Mercadona + Carrefour + Dia + Alcampo (las 4 con tienda online y catálogo amplio, y con scrapers/clientes de referencia). Lidl y Aldi: **sin precios online de alimentación**; en v1 solo precio aportado por usuarios o estimación marcada como tal. Eroski/Consum/ECI/BM/Bonpreu/Gadis: fase 2-3.
3. **Obtención** (enfoque C de 5.2): job diario o semanal, solo para los productos del catálogo canónico (~300-1.000 por cadena), 1 req/s, UA identificable, sin imágenes ni descripciones, sin eludir protecciones. Mercadona: valorar la ruta de ficha `/product/<id>` (permitida por robots.txt según lectura [S]) antes que `/api` (bloqueada según esa lectura), y confirmar leyendo el archivo real. Carrefour: si el muro anti-bot impide acceder sin proxy residencial, **no insistir**: usar crowdsourcing o licencia.
4. **Presentación**: "precio orientativo, online, zona X, comprobado el DD/MM", enlace a la ficha de la cadena, nunca imitar la marca/diseño de la cadena, aviso de que puede variar. No exponer una API pública de precios ni descarga masiva (evita el enfoque D).
5. **Paralelo (empezar ya, es barato)**: escribir a Findit y a las cadenas pidiendo autorización/licencia o API de partner; guardar copia fechada de las condiciones de uso y robots.txt de cada cadena; **revisión legal breve** antes del lanzamiento público.
6. **Estimación de reserva** si falta precio real: media por categoría de OCU/INE o último precio conocido, siempre marcada como estimación.

### Evolución

| Fase | Qué |
|---|---|
| v1.5 | Escáner de código de barras / foto de etiqueta -> precio aportado por el usuario (con Open Prices como backend opcional: compartir bajo ODbL y beneficiarse de su OCR). Cubre Lidl, Aldi y tiendas físicas |
| v2 | OCR de **tickets** con anonimización en servidor (recortar nombre, tarjeta, fidelización antes de guardar), consentimiento explícito y política de privacidad (RGPD). Validación cruzada: un precio de usuario confirma/corrige el scrapeado |
| v2 | Más cadenas (Eroski, Consum, ECI, BM...) vía acuerdos o scraping de baja frecuencia |
| v3 | Si hay tracción: licencia de datos con cadenas o con un agregador, o programa de partners (afiliación/click-out), que a la vez desplaza el riesgo legal |
| Siempre | Comparar por **coste de la cesta/menú**, no por producto; mostrar "dónde es más barato" con rango de confianza y fecha |

### Preguntas abiertas (a verificar antes de decidir)

- Texto real de las condiciones de uso / aviso legal de Mercadona, Carrefour, Dia, Alcampo (prohibición de extracción automatizada, derecho sui generis expreso).
- Contenido real de `robots.txt` de cada cadena (el de Mercadona solo lo leí resumido por una herramienta automática).
- Si el precio de Carrefour/Dia varía por CP o tienda en la práctica.
- Cobertura online real (zonas) de Eroski, Consum, ECI, BM, Bonpreu, Gadis.
- Fecha de último commit y licencia de la mayoría de repos de la sección 3.
- Jurisprudencia española más reciente sobre scraping de precios (la búsqueda solo devolvió Ryanair 2008-2013).

---

## 8. Fuentes

- Mercadona (Apify, abotapi): https://apify.com/abotapi/mercadona-es-scraper
- Carrefour (Apify, abotapi): https://apify.com/abotapi/carrefour-es-scraper.md
- Dia (Apify, studio-amba): https://apify.com/studio-amba/dia-es-scraper.md
- mercapy: https://github.com/jtayped/mercapy
- mercadona-cli (warehouse): https://mintlify.wiki/ivorpad/mercadona-cli/configuration/warehouse-location
- merca_ex: https://readme.hex.pm/merca_ex/0.1.0
- mercaapi: https://awesome.ecosyste.ms/projects/github.com%2Fm0wer%2Fmercaapi
- Tema GitHub mercadona-scraping: https://www.github.com/topics/mercadona-scraping
- scraping-inflation: https://www.npmjs.com/package/scraping-inflation
- Precio al Plato: https://github.com/precio-al-plato
- robots.txt Mercadona: https://tienda.mercadona.es/robots.txt
- Findit (cómo funciona): https://finditapp.es/como-funciona
- SoySuper: https://www.producthunt.com/products/soysuper/launches
- Open Prices: https://openfoodfacts.github.io/open-prices , https://openfoodfacts.github.io/open-prices/guides/data/ , https://openfoodfacts.github.io/open-prices/topics/ai/ , API https://prices.openfoodfacts.org/api/v1/prices
- datos.gob.es (solicitud precios supermercados): https://datos.gob.es/es/solicitud-de-datos/precios-diarios-actualizados-de-los-supermercados
- OCU: https://www.ocu.org/consumo-familia/supermercados/informe/cadenas-mas-baratas
- Lidl online (Alimarket): https://www.alimarket.es/alimentacion/noticia/297778/lidl-inicia-la-venta-online-de-alimentacion-a-traves-de-lola-market
- Aldi y Glovo: https://www.alimarket.es/alimentacion/noticia_amp/329880/aldi-da-el-salto-al-ecommerce-de-la-mano-de-glovo
- Alcampo y Ocado: https://www.ocadogroup.com/about-us/osp-partners/alcampo
- TJUE C-30/14: https://inenuitvoer.sdu.nl/content/CELEX-62014CJ0030-ENG , https://legalblogs.wolterskluwer.com/copyright-blog/ryanair-ltd-v-pr-aviation-bv-contracts-rights-and-users-in-a-low-cost-database-law/
- STS 572/2012 Ryanair/Atrápalo: https://vlex.es/vid/desleal-ryanair-atrapalo-as-411388894
- TDM / Directiva 2019/790: https://www.cuatrecasas.com/es/portugal/articulo/ue-transposicion-de-la-directiva-ue-2019-790-i
- Dataset Dia 2021 (Zenodo): https://zenodo.org/record/4675690
- TFG UB 2024: https://diposit.ub.edu/dspace/bitstream/2445/221688/1/TFG-EST_Ortun%cc%83o_2024.pdf
