# Lector personal de precios — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un programa de línea de órdenes (`pnpm precios`) que cada persona ejecuta en su ordenador para leer los precios de Aldi y Carrefour de los productos del catálogo, respetando robots.txt y sin saltar bloqueos, y un importador en el núcleo para que la app use ese archivo.

**Architecture:** Funciones puras en `scripts/precios/` (robots.txt, JSON-LD, sitemaps) y un lector con la red inyectada (`pedir`, `esperar`) para probarlo sin conexión. Dos CLI finas (`pnpm precios`, `pnpm candidatos`) usan `fetch` de Node. El formato del archivo resultante y su validación viven en `src/core/` porque la app (plan 3) lo importa en el navegador.

**Tech Stack:** Node 24 (`fetch`, `AbortSignal.timeout`, `zlib`), TypeScript 6 estricto, tsx, Vitest. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-12-05-menu-semanal-design.md` (§5.4 y, sobre todo, §10, que la sustituye). Contexto legal: `docs/investigacion/04-condiciones-uso.md`.

## Global Constraints

- No se publica ningún precio de ninguna cadena: nada de precios en `data/`, `public/` ni en git. Las salidas `precios-personales.json` y `candidatos-*.json` van en `.gitignore`.
- Cadenas del lector: solo `aldi` (host `www.aldi.es`) y `carrefour` (host `www.carrefour.es`), siempre `https:`. Cualquier otra URL o cadena se rechaza **sin hacer la petición**.
- User-Agent exacto: `menu-semanal-precios/1.0 (+https://github.com/marcosvil01/menu-semanal; uso personal)`. Nombre para robots.txt: `menu-semanal-precios`.
- Al menos 3000 ms entre dos peticiones cualesquiera (fichas, robots.txt y sitemaps), una a una, sin paralelo. Tiempo máximo por petición: 20 000 ms. Sin reintentos.
- Un 403, 429 o 503 detiene esa cadena el resto de la ejecución. Nunca se cambia el User-Agent ni las cabeceras para pasar un bloqueo, ni se usan proxies.
- Solo se piden páginas HTML, robots.txt y sitemaps; nunca imágenes.
- Fechas `yyyy-mm-dd` (`new Date().toISOString().slice(0, 10)`); un timestamp ISO completo cuenta como antiguo en el núcleo.
- Los tests no usan la red. Los precios, nombres e ids de las fixtures son inventados (misma forma que las webs reales, otros valores).
- Mensajes en español; nunca la palabra "seguro".
- Solo `highs` como dependencia de producción; no se añade ninguna otra (tampoco de desarrollo).
- Commits Conventional en español, autor marcosvil01, sin firmas de IA, sin push.

## Review Focus

1. Ficha con varios `Product` en su JSON-LD (carrusel de relacionados) con precios distintos → `null`, nunca se adivina cuál es (Task 2).
2. Ficha que redirige a otra página (Carrefour resuelve por id e ignora el slug; un id reutilizado sirve otro producto) → fallo "la ficha redirige a otra página", sin precio (Task 4).
3. Precio que se multiplica o divide por más de 3 respecto al anterior (el súper cambió el formato: pack de 6 en vez de 1) → se conserva el anterior y se anota el fallo (Task 4).
4. Archivo `precios-personales.json` manipulado, viejo o de otra versión (euros negativos, producto desconocido, fecha con hora, 100 000 entradas, `null`) → se descarta lo inválido con errores en español, nunca lanza (Task 3).
5. Web que se cae o bloquea a mitad (403 tras 2 fichas) → esa cadena se detiene sin más peticiones, la otra sigue, y los precios anteriores de la cadena bloqueada se conservan (Task 4).

---

### Task 1: robots.txt

**Files:**
- Create: `scripts/precios/robots.ts`
- Test: `tests/precios/robots.test.ts`

**Interfaces:**
- Produces: `permitido(robotsTxt: string, agente: string, ruta: string): boolean`. `ruta` = `pathname + search` de la URL.

Semántica de RFC 9309: líneas `clave: valor` sin distinguir mayúsculas en la clave, espacios opcionales (`User-agent:*` vale), comentarios `#`. Se usan los grupos cuyo `User-agent` coincide con `agente` (sin distinguir mayúsculas); si no hay ninguno, los de `*`. **Varios grupos que aplican se juntan.** Varias líneas `User-agent` seguidas forman un grupo. Gana la regla que coincide con más caracteres; si empatan, gana `Allow`. `*` = cualquier secuencia, `$` final = fin de ruta. `Disallow:` vacío no bloquea nada. Las demás claves (`Sitemap`, `Crawl-delay`) se ignoran.

- [ ] **Step 1: Write the failing tests** — `describe('permitido')`:
  - `robots vacío permite todo`: `permitido('', 'menu-semanal-precios', '/x')` → `true`.
  - `junta varios grupos de *`: texto con tres bloques `User-agent:*` (sin espacio): el 1º `Disallow: /buscador/`, el 2º `Disallow: /*-euros-a-*`, el 3º `Disallow: /*?sort=*` → `/buscador/leche` false, `/supermercado/leche-2-euros-a-3/R-1/p` false, `/c?sort=asc` false, `/supermercado/leche-entera/R-521/p` true.
  - `comodín y fin de ruta`: `Disallow: /can$` → `/can` false, `/canela` true; `Disallow: /*?*filters` → `/productos.html?x=1&filters=a` false.
  - `gana la más larga y Allow en empate`: `Disallow: /producto/` + `Allow: /producto/leche` → `/producto/leche-1.html` true, `/producto/pan.html` false; `Disallow: /a` + `Allow: /a` → `/a` true.
  - `grupo propio antes que *`: `User-agent: *\nDisallow: /` + `User-agent: Menu-Semanal-Precios\nDisallow: /privado` → `/producto/x` true, `/privado` false.
  - `bots nombrados no afectan`: `User-agent: MJ12bot\nDisallow: /` + `User-agent: *\nDisallow: /basket` → `/products/x/1` true.
  - `Disallow vacío`: `User-agent: *\nDisallow:` → `/x` true.
- [ ] **Step 2:** `pnpm vitest run tests/precios/robots.test.ts` → FAIL (módulo no existe).
- [ ] **Step 3: Implement `permitido`** — convertir cada patrón en `RegExp` escapando todo salvo `*` (→ `.*`) y `$` final (→ `$`), anclado al inicio; longitud de coincidencia = longitud del patrón sin comodines.
- [ ] **Step 4:** el mismo comando → PASS.
- [ ] **Step 5: Commit** `feat(precios): lectura de robots.txt`.

### Task 2: Precio del JSON-LD de una ficha

**Files:**
- Create: `scripts/precios/jsonld.ts`
- Create: `tests/fixtures/paginas/aldi.html`, `tests/fixtures/paginas/carrefour.html`
- Test: `tests/precios/jsonld.test.ts`

**Interfaces:**
- Produces: `interface PrecioPagina { euros: number; gtin?: string; nombre?: string }` y `extraerPrecio(html: string): PrecioPagina | null`.

Reglas: leer todos los `<script type="application/ld+json">` (comillas simples o dobles, otros atributos permitidos); un bloque con JSON roto se salta. Cada bloque puede ser objeto, array o tener `@graph`. Un nodo es producto si `@type` es `"Product"` o un array que lo contiene. Su `offers` puede ser objeto o array; vale `@type` `Offer` (`price`) o `AggregateOffer` (`lowPrice`). Precio número o texto (`"4.45"`, `"4,45"`, `"1.234,50"`). Exige `priceCurrency === "EUR"`. Precio no finito o ≤ 0 = sin precio. Si quedan varios precios distintos en la página → `null`; si todos coinciden, ese. `gtin` = `gtin13` o `gtin`; `nombre` = `name`.

Fixtures (valores inventados, forma real comprobada el 2026-12-05):
- `aldi.html`: página con 5 bloques: `BreadcrumbList`, dos `ImageObject` y un `Product` con `"sku":"000001"`, `"brand":{"@type":"Brand","name":"MARCA®"}` y `"offers":{"@type":"Offer","url":"…","priceCurrency":"EUR","price":1.11,"availability":"https://schema.org/InStock"}` (precio **número**), más HTML y `<script>` normales alrededor.
- `carrefour.html`: un `Product` con `"gtin13":"0000000000017"`, `"aggregateRating":{}` y `"offers":{"price":"2.22","@type":"Offer",…,"priceCurrency":"EUR"}` (precio **texto**), y después un `BreadcrumbList`.

- [ ] **Step 1: Write the failing tests** — `describe('extraerPrecio')`:
  - `aldi: precio número` → `{ euros: 1.11, nombre: <nombre de la fixture> }` (sin `gtin`).
  - `carrefour: precio texto y gtin13` → `{ euros: 2.22, gtin: '0000000000017', nombre: … }`.
  - `coma decimal y miles`: `"4,45"` → 4.45; `"1.234,50"` → 1234.5.
  - `@graph y array de ofertas`: `{"@graph":[{"@type":["Product"],"offers":[{"@type":"Offer","price":"3.30","priceCurrency":"EUR"}]}]}` → 3.3.
  - `AggregateOffer usa lowPrice` → `lowPrice: "0.99"` → 0.99.
  - `bloque roto se salta`: un bloque `{roto` + uno válido → precio del válido.
  - `sin Product, otra moneda, precio 0 o ausente` → `null` en cada caso.
  - `varios productos con precios distintos → null` (Review Focus 1); dos con el mismo precio → ese precio.
- [ ] **Step 2:** `pnpm vitest run tests/precios/jsonld.test.ts` → FAIL.
- [ ] **Step 3: Implement `extraerPrecio`** en `scripts/precios/jsonld.ts` (sin parser de HTML: expresión regular sobre las etiquetas `script`).
- [ ] **Step 4:** el mismo comando → PASS.
- [ ] **Step 5: Commit** `feat(precios): precio desde el JSON-LD de la ficha`.

### Task 3: Archivo de precios personales (núcleo)

**Files:**
- Create: `src/core/preciosPersonales.ts`
- Modify: `src/core/index.ts` (exportar)
- Test: `tests/core/preciosPersonales.test.ts`

**Interfaces:**
- Consumes: `PrecioLector`, `Catalogo` de `src/core/types.ts`.
- Produces:
  - `interface ArchivoPrecios { formato: 'menu-semanal/precios'; version: 1; generado: string; precios: PrecioLector[] }`
  - `crearArchivoPrecios(precios: PrecioLector[], hoy: string): ArchivoPrecios` — una entrada por producto (la de fecha mayor), ordenada por `producto`.
  - `leerPreciosPersonales(datos: unknown, cat: Catalogo): { precios: PrecioLector[]; errores: string[] }` — nunca lanza.
  - `index.ts` exporta las dos funciones y `type ArchivoPrecios`.

Validación (es una frontera de confianza: el archivo lo trae el usuario):
- `datos` no objeto, `formato` distinto o `version !== 1` → `{ precios: [], errores: ['El archivo no es de precios de menu-semanal (o es de otra versión).'] }`.
- `precios` no array o más de 20 000 entradas → error y `precios: []`.
- Por entrada: objeto; `producto` string que existe en `cat.productos`; `euros` número finito > 0 y < 1000; `fecha` que cumple `/^\d{4}-\d{2}-\d{2}$/`. Si falla, se descarta con un error `Entrada <i>: <motivo>`; los errores se cortan a los 20 primeros más una línea `… y N más`.

- [ ] **Step 1: Write the failing tests**:
  - `ida y vuelta`: `leerPreciosPersonales(crearArchivoPrecios(p, '2026-12-05'), catalogo)` devuelve los mismos precios y `errores: []` (usar ids de producto de `tests/fixtures/catalogo.ts`).
  - `crearArchivoPrecios deja el más reciente por producto y ordena`.
  - `rechaza otro formato, otra versión, null, string` → `precios: []` y el mensaje exacto de arriba.
  - `descarta entradas malas y conserva las buenas`: euros `-1`, `NaN` (vía objeto), `0`, `1000`; producto desconocido; fecha `'2026-12-05T10:00:00Z'` y `'05/12/2026'`; entrada `null` → cada una descartada con su error; la buena se conserva.
  - `más de 20 000 entradas` → `precios: []` con error.
  - `muchos errores se resumen`: 50 entradas malas → 21 líneas de error, la última `… y 30 más`.
- [ ] **Step 2:** `pnpm vitest run tests/core/preciosPersonales.test.ts` → FAIL.
- [ ] **Step 3: Implement** en `src/core/preciosPersonales.ts` (sin APIs de Node ni del navegador).
- [ ] **Step 4:** el mismo comando → PASS; `pnpm typecheck` limpio.
- [ ] **Step 5: Commit** `feat(core): archivo de precios personales`.

### Task 4: Lector con la red inyectada

**Files:**
- Create: `scripts/precios/lector.ts`
- Test: `tests/precios/lector.test.ts`

**Interfaces:**
- Consumes: `permitido` (Task 1), `extraerPrecio` (Task 2), `Producto`, `PrecioLector`, `Cadena`.
- Produces:
  - `AGENTE = 'menu-semanal-precios'`, `USER_AGENT` (texto exacto de Global Constraints), `PAUSA_MS = 3000`.
  - `HOSTS_LECTOR: Partial<Record<Cadena, string>> = { aldi: 'www.aldi.es', carrefour: 'www.carrefour.es' }`.
  - `interface Respuesta { status: number; texto: string; urlFinal: string }`
  - `interface OpcionesLector { pedir(url: string): Promise<Respuesta>; esperar(ms: number): Promise<void>; hoy: string; anteriores?: PrecioLector[]; pausaMs?: number }`
  - `interface InformeLector { precios: PrecioLector[]; fallos: { producto: string; motivo: string }[]; bloqueadas: Cadena[]; leidos: number }`
  - `leerPrecios(productos: Producto[], op: OpcionesLector): Promise<InformeLector>`

Comportamiento:
- Se ignoran (sin fallo) los productos de cadenas que no están en `HOSTS_LECTOR`. Producto de cadena del lector sin `url`, con URL no `https:` o con host distinto del de su cadena → fallo `URL no válida para <cadena>`, sin petición.
- Orden: por cadena (`aldi`, luego `carrefour`) y por `producto.id`. Antes de la primera ficha de un host se pide `https://<host>/robots.txt`: 200 → reglas; 404 → todo permitido; cualquier otra cosa (403, 5xx, error de red) → la cadena queda en `bloqueadas` y sus productos fallan con `robots.txt no disponible`.
- Antes de **cada** petición salvo la primera de la ejecución: `await esperar(pausaMs ?? PAUSA_MS)`.
- Ruta no permitida por robots → fallo `robots.txt no lo permite`, sin petición.
- `pedir` lanza (red, tiempo agotado) → fallo `sin respuesta`. 404/410 → `la ficha ya no existe`. 403/429/503 → la cadena entra en `bloqueadas`; esa ficha y las siguientes de la cadena fallan con `<cadena> ha bloqueado el acceso` sin más peticiones. Otro estado ≠ 200 → `HTTP <status>`.
- 200 con `pathname` de `urlFinal` distinto del pedido → `la ficha redirige a otra página` (Review Focus 2). 200 sin precio → `la ficha no trae precio`.
- Con precio anterior del producto (último de `anteriores`): si `nuevo / anterior > 3` o `< 1/3` → fallo `salto de precio sospechoso (<anterior> € → <nuevo> €)` y se conserva el anterior (Review Focus 3).
- `precios` = `anteriores` (todos, también de productos no pedidos) sustituyendo los leídos hoy por `{ producto, euros, fecha: hoy }`; `leidos` = número de precios nuevos aceptados.

- [ ] **Step 1: Write the failing tests** con un `pedir` falso que registra las URLs y devuelve respuestas por URL, y un `esperar` falso que registra los ms:
  - `lee aldi y carrefour`: dos productos (fixtures de Task 2 como cuerpo) → `precios` con 1.11 y 2.22, `fecha: hoy`, `leidos: 2`; URLs pedidas en orden: robots de aldi, ficha aldi, robots de carrefour, ficha carrefour.
  - `pausa de 3000 ms entre peticiones`: con 4 peticiones, `esperar` recibe exactamente `[3000, 3000, 3000]`.
  - `respeta robots`: robots con `Disallow: /producto/` → fallo `robots.txt no lo permite` y la ficha **no** se pide.
  - `robots 404 permite; robots 403 bloquea la cadena`.
  - `403 a mitad detiene solo esa cadena` (Review Focus 5): 3 productos de aldi (2º responde 403) + 1 de carrefour → el 3º de aldi no se pide, carrefour sí; `bloqueadas: ['aldi']`; los `anteriores` de aldi siguen en `precios`.
  - `ignora otras cadenas y rechaza hosts ajenos`: producto `alcampo` → ni fallo ni petición; producto `aldi` con `url: 'https://evil.example/x'` y con `http://www.aldi.es/…` → fallo `URL no válida para aldi`, sin petición.
  - `redirección a otra página → fallo` (Review Focus 2).
  - `salto sospechoso conserva el anterior` (Review Focus 3): anterior 1.00, nuevo 3.50 → fallo con el texto exacto y precio 1.00 con su fecha antigua; anterior 1.00 y nuevo 2.90 → aceptado.
  - `error de red → sin respuesta; 404 → ya no existe; sin precio → la ficha no trae precio`.
- [ ] **Step 2:** `pnpm vitest run tests/precios/lector.test.ts` → FAIL.
- [ ] **Step 3: Implement `leerPrecios`** en `scripts/precios/lector.ts` (sin `fetch`: todo pasa por `op.pedir`).
- [ ] **Step 4:** el mismo comando → PASS.
- [ ] **Step 5: Commit** `feat(precios): lector con robots, pausas y bloqueos`.

### Task 5: `pnpm precios`

**Files:**
- Create: `scripts/precios/red.ts`, `scripts/precios.ts`
- Modify: `package.json` (script `"precios": "tsx scripts/precios.ts"`), `.gitignore` (`precios-personales.json`, `candidatos-*.json`), `README.md` (sección "Precios personales")
- Test: `tests/precios/resumen.test.ts`

**Interfaces:**
- Consumes: `leerPrecios`, `USER_AGENT`, `HOSTS_LECTOR` (Task 4); `crearArchivoPrecios`, `leerPreciosPersonales` (Task 3); `construirCatalogo` (`scripts/build-catalog.ts`).
- Produces:
  - `pedirReal(url: string): Promise<Respuesta>` en `red.ts`: `fetch(url, { headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xml,text/plain' }, redirect: 'follow', signal: AbortSignal.timeout(20_000) })` → `{ status, texto: await r.text(), urlFinal: r.url }`.
  - `resumen(productos: Producto[], precios: PrecioLector[], hoy: string): { cadena: Cadena; mapeados: number; recientes: number; porcentaje: number }[]` — solo cadenas de `HOSTS_LECTOR` con algún producto; `recientes` = productos con precio de hace menos de 8 días; `porcentaje` entero redondeado.

CLI (guardado igual que `build-catalog.ts`, `import.meta.url` vs `pathToFileURL(process.argv[1]).href`):
- Productos: `--productos <archivo.json>` (array de `Producto`) o, por defecto, `construirCatalogo('data')`; si hay errores de catálogo, se imprimen y `exitCode = 1`.
- Anteriores: `precios-personales.json` si existe, pasado por `leerPreciosPersonales` (con un catálogo cuyos `productos` son los de esta ejecución); sus errores se imprimen como avisos.
- Escribe `precios-personales.json` (`crearArchivoPrecios`, 2 espacios, salto de línea final) y muestra por cadena: `aldi: 12 leídos, 1 fallo, 92 % con precio de esta semana`, cada fallo en una línea, y `aldi ha bloqueado el acceso: no se insiste.` si aplica. Al empezar imprime cuántas fichas va a pedir y el tiempo estimado (`fichas × 3 s`).
- README, sección "Precios personales": qué hace, `pnpm precios`, que solo es para uso personal, que respeta robots.txt y las condiciones de cada web, que **no se deben publicar** los precios obtenidos, que Alcampo no se lee porque bloquea a los programas, y cómo importar el archivo en la app (plan 3).

- [ ] **Step 1: Write the failing test** `resumen`: 3 productos aldi (precios de hace 0, 7 y 8 días respecto a `hoy`) + 1 alcampo → `[{ cadena: 'aldi', mapeados: 3, recientes: 2, porcentaje: 67 }]`.
- [ ] **Step 2:** `pnpm vitest run tests/precios/resumen.test.ts` → FAIL.
- [ ] **Step 3: Implement** `red.ts`, `resumen` y la CLI en `scripts/precios.ts`; `package.json`, `.gitignore`, `README.md`.
- [ ] **Step 4:** `pnpm test && pnpm typecheck` → todo verde. `pnpm precios` con el catálogo de prueba (sus productos no tienen `url`) termina sin pedir nada a la red, muestra los fallos `URL no válida…` y escribe `precios-personales.json`; `git status` no lo muestra.
- [ ] **Step 5: Commit** `feat(precios): orden pnpm precios y aviso de uso personal`.

### Task 6: Candidatos desde los sitemaps

**Files:**
- Create: `scripts/precios/candidatos.ts`, `scripts/candidatos.ts`
- Create: `tests/fixtures/sitemaps/indice.xml`, `tests/fixtures/sitemaps/productos.xml`
- Modify: `package.json` (`"candidatos": "tsx scripts/candidatos.ts"`)
- Test: `tests/precios/candidatos.test.ts`

**Interfaces:**
- Consumes: `permitido`, `AGENTE`, `PAUSA_MS`, `HOSTS_LECTOR`, `Respuesta`; `pedirReal`; `construirCatalogo`; `Ingrediente`.
- Produces:
  - `extraerLocs(xml: string): { tipo: 'indice' | 'urls'; locs: string[] }` (`<sitemapindex>` → `indice`; entidades `&amp;` decodificadas).
  - `proponerCandidatos(urls: string[], ingredientes: Ingrediente[], max = 3): Record<string, string[]>`
  - `SITEMAPS: Partial<Record<Cadena, { indice: string; esProducto: (url: string) => boolean }>>` con `aldi: { indice: 'https://www.aldi.es/.aldi-nord-sitemap.xml', esProducto: (u) => /\/producto\/[^/]+-\d+\.html$/.test(new URL(u).pathname) }` y `carrefour: { indice: 'https://www.carrefour.es/crs/cdn-static/sitemap-food/index.xml', esProducto: (u) => /^\/supermercado\/.+\/R-[^/]+\/p$/.test(new URL(u).pathname) }`.

`proponerCandidatos`: normaliza (minúsculas, sin tildes vía `NFD`, separa por todo lo que no es letra o número); tokens del nombre del ingrediente de 3+ letras; candidata = URL cuyo slug (último segmento del `pathname`) contiene **todos** esos tokens; ordena por menos tokens sobrantes y luego alfabético; hasta `max` por ingrediente; ingredientes sin candidatas aparecen con `[]`.

CLI `pnpm candidatos <aldi|carrefour>`: comprueba robots.txt del host (mismas reglas que el lector), pide el índice, y si es `indice` cada sitemap hijo (como mucho 20; `.gz` → `zlib.gunzipSync` sobre el cuerpo en bytes) con `PAUSA_MS` entre peticiones; 403/429/503 detiene; filtra con `esProducto` y escribe `candidatos-<cadena>.json` (`{ ingrediente: urls[] }`) para revisión humana. No escribe en `data/`.

- [ ] **Step 1: Write the failing tests**:
  - `extraerLocs índice y urls`: la fixture `indice.xml` (2 `<sitemap><loc>`) → `tipo: 'indice'`, 2 locs; `productos.xml` (5 `<url><loc>`, una con `&amp;`) → `tipo: 'urls'`, 5 locs con `&` decodificado.
  - `propone por tokens y sin tildes`: ingrediente `Lentejas pardinas` + URLs `…/producto/lentejas-pardinas-123.html`, `…/producto/lentejas-pardinas-cocidas-bote-456.html`, `…/producto/garbanzos-789.html` → `['…lentejas-pardinas-123.html', '…lentejas-pardinas-cocidas-bote-456.html']`; `Plátano de Canarias` casa con `…/producto/platano-canarias-1.html` (el token `de` se ignora por corto).
  - `máximo y vacíos`: 5 coincidencias → 3; ingrediente sin coincidencias → `[]`.
  - `esProducto`: `https://www.aldi.es/producto/leche-entera-872200.html` true, `https://www.aldi.es/productos/lacteos.html` false; `https://www.carrefour.es/supermercado/leche-entera/R-521005803/p` true, `https://www.carrefour.es/supermercado/la-despensa/cat20001/c` false.
- [ ] **Step 2:** `pnpm vitest run tests/precios/candidatos.test.ts` → FAIL.
- [ ] **Step 3: Implement** `scripts/precios/candidatos.ts` y la CLI `scripts/candidatos.ts`.
- [ ] **Step 4:** `pnpm test && pnpm typecheck` → todo verde.
- [ ] **Step 5: Commit** `feat(precios): candidatos de producto desde los sitemaps`.

### Comprobación final (controlador, en el PC de Marcos, uso personal)

Con un archivo temporal fuera del repo con 2 productos reales (una leche de Aldi y una de Carrefour, `cantidad` correcta): `pnpm precios --productos <archivo>` → muestra 2 precios leídos o, si una web bloquea, el aviso de bloqueo sin reintentos. Se borra el archivo después; nada entra en git.
