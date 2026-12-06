# Pantallas que faltan (plan 3b) — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Completar las pantallas de §5.1 que faltan tras el 3a (Receta, Despensa, Precios, Datos y avisos) y los extras de Semana (raciones, coste, "por qué este plato", "como fuera", mover), y cerrar los pendientes M4-M12 de la revisión final del 3a.

**Architecture:** Igual que el 3a: funciones puras en `src/app/datos/` probadas sin DOM; pantallas en `src/app/pantallas/` probadas con Testing Library, motor y almacén falsos. Las pantallas nuevas cuelgan de "Más" o de una comida de Semana y se abren con el hash (`#receta/<clave>`, `#mas/despensa`, `#mas/precios`, `#mas/datos`). El estado sigue siendo `EstadoApp` versión 1, con campos nuevos opcionales que `validarEstado` rellena con su valor por defecto.

**Tech Stack:** el del 3a, sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-12-05-menu-semanal-design.md` §5.1 (pantallas 2, 4, 5, 6, 7), §3, §10. Diseño: `docs/diseno/direccion.md`. Pendientes: `docs/superpowers/plans/2026-12-05-plan-00-indice.md` ("Plan 3b").

## Global Constraints

- Todo lo de Global Constraints del plan 3a sigue vigente: núcleo sin DOM, CSP sin atributo `style`, nada sale del navegador, textos en español de España con tuteo, nunca "seguro", objetivos ≥ 44 px, `prefers-reduced-motion`, tests sin red y en serie, commits como marcosvil01 sin firmas de IA ni push.
- Fechas `yyyy-mm-dd`. `hoy` pasa a calcularse en hora local (`toLocaleDateString('sv-SE')` da `yyyy-mm-dd`) y se recalcula al volver a la pestaña (M8); el núcleo lo sigue tratando como fecha sin hora.
- Datos importados (archivo de precios, copia de datos) son la frontera de confianza: se validan con `leerPreciosPersonales` / `importarEstado`, nunca se confía en su forma, y un archivo de más de 5 MB se rechaza antes de leerlo ("El archivo es demasiado grande.").
- Campos nuevos de `EstadoApp`: `caducaPronto: string[]` (ids de ingrediente) y en `SemanaGuardada` `fuera: Clave[]`; ausentes o inválidos → `[]` sin error.
- Nutrición (§5.1.4) no se muestra: el catálogo aún no la trae (plan 4).

## Review Focus

1. Importar una copia de datos con una persona alérgica que ya no está en el archivo, o con otra semana → la semana se valida contra las personas importadas; nunca queda una semana que incumple una alergia (Task 5).
2. Archivo de precios de otra app, roto o enorme → mensaje claro y los precios actuales intactos (Task 4).
3. "Mover" una comida a un hueco cuyo tiempo máximo es menor que el de la receta, o a otra franja que la receta no admite, o dentro de una tanda → no se permite y se dice por qué (Task 2).
4. Marcar "como fuera" una comida que es la mitad de una tanda → se regenera sin dejar sobras de una comida que ya no se cocina (Task 2).
5. Precio escrito a mano con coma decimal ("1,35"), vacío, negativo o con texto → se acepta solo un número ≥ 0 con hasta 2 decimales; el resto da error bajo el campo (Task 4).

---

### Task 1: Pantalla Receta

**Files:**
- Create: `src/app/datos/receta.ts`, `src/app/pantallas/Receta.tsx`
- Modify: `src/app/App.tsx` (ruta `#receta/<clave>`), `src/app/pantallas/Semana.tsx` (el nombre del plato es un enlace a su receta)
- Test: `tests/app/receta.test.ts`, `tests/app/receta-pantalla.test.tsx`

**Interfaces:**
- Produces: `vistaReceta(comida: ComidaPlan, cat: Catalogo, personas: Persona[]): { receta: Receta; raciones: number; ingredientes: { texto: string; cantidad: string }[]; variantes: { persona: string; cambios: string[] }[] } | null` — `raciones` = suma de `racion` de los comensales; cantidades de la receta base × raciones con `cantidadConUnidad` de `lista.ts` (los `opcional` con "(opcional)"); `variantes` = por comensal con variante distinta de `'base'`, frases "Para {nombre}: {ingrediente} en lugar de {ingrediente}". `null` si la receta no está en el catálogo.

Pantalla: título, "{raciones} raciones", tiempo, alérgenos como en Semana (misma función; extráela a `src/app/datos/alergenos.ts` si hace falta compartirla), "Revisa siempre la etiqueta.", ingredientes, variantes, pasos numerados, coste por ración si hay precios (`costeRacionDe`), botón "Mantener la pantalla encendida" (`navigator.wakeLock.request('screen')`; si no existe, el botón no aparece; se suelta al salir) y "Volver a la semana".

- [ ] **Step 1: Tests**: `vistaReceta` escala 2 comensales de ración 1 y 0,5 a 1,5 raciones ("120 g" de 80 g/ración); variante de una persona produce su frase; receta inexistente → `null`. Pantalla: desde Semana, pulsar el plato abre `#receta/0-comida` con sus pasos; con `navigator.wakeLock` falso, pulsar el botón llama a `request('screen')` y el botón pasa a "Apagar pantalla encendida"; sin `wakeLock` no hay botón.
- [ ] **Step 2-4:** FAIL → implementar → verde + typecheck.
- [ ] **Step 5: Commit** `feat(app): pantalla de receta con modo cocina`.

### Task 2: Semana: raciones, coste, por qué, como fuera y mover

**Files:**
- Create: `src/app/datos/semana.ts`
- Modify: `src/app/pantallas/Semana.tsx`, `src/app/datos/estado.ts` (campo `fuera`), `src/app/datos/entrada.ts` (`huecosDeAjustes` salta las claves de `fuera`)
- Test: `tests/app/semana-datos.test.ts`, `tests/app/semana.test.tsx`

**Interfaces:**
- Produces:
  - `porQue(comida: ComidaPlan, e: EstadoApp, cat: Catalogo, hoy: string): string[]` — frases: "Cuesta {euros} por ración" (si hay precio), "De temporada: {ingredientes}" (los de la receta con `temporada` que incluye el mes), "Aprovecha de tu despensa: {ingredientes}", "Sobras del {día}" si `sobrasDe`.
  - `puedeMover(semana: SemanaGuardada, cat: Catalogo, ajustes: Ajustes, desde: Clave, hasta: Clave): { ok: true } | { ok: false; motivo: string }` — no si alguna de las dos es de tanda ("Las comidas de una tanda no se pueden mover."), si la receta no admite la franja de destino ("{plato} no es para {franja}."), si su tiempo pasa del máximo del día de destino ("{plato} tarda {n} min y ese día tienes {m}."), o si el destino no se planifica.
  - `mover(semana, desde, hasta): SemanaGuardada` — intercambia las dos comidas (o mueve a un hueco vacío), mantiene `compra` y `euros` (mismas recetas y comensales) y mueve sus fijadas.
- `SemanaGuardada.fuera: Clave[]`.

Pantalla: cada comida muestra "{n} raciones" y su coste si hay precio; un "¿Por qué este plato?" desplegable (`<details>`) con `porQue`; acción "Como fuera" (añade la clave a `fuera` y regenera con `fijadasParaCambio`-equivalente: las sueltas fijadas, sin esa clave; si era tanda, la otra mitad queda libre) y "Volver a planificar" para deshacer; "Mover" abre la hoja con los huecos destino válidos (los no válidos aparecen desactivados con su motivo).

- [ ] **Step 1: Tests**: `porQue` con un ingrediente de temporada y otro en despensa; `puedeMover` cubre los 4 motivos exactos y un caso válido; `mover` intercambia y conserva `compra`; Review Focus 3 en pantalla (destino inválido desactivado con su motivo); Review Focus 4 con highs real: semana con tanda, "Como fuera" en el origen → ningún `sobrasDe` apunta a una clave de `fuera` y ningún aviso empieza por "No hemos podido poner".
- [ ] **Step 2-4:** FAIL → implementar → verde.
- [ ] **Step 5: Commit** `feat(app): raciones, por qué, como fuera y mover en la semana`.

### Task 3: Despensa

**Files:**
- Create: `src/app/pantallas/Despensa.tsx`
- Modify: `src/app/datos/estado.ts` (`caducaPronto`), `src/app/datos/entrada.ts` (pasa `caducaPronto`), `src/app/pantallas/Mas.tsx` (enlace), `src/app/App.tsx` (ruta `#mas/despensa`)
- Test: `tests/app/despensa.test.tsx`

Pantalla: lista de lo que hay (`despensa` con valor > 0) por sección: nombre, cantidad editable (número ≥ 0 en la unidad del ingrediente; 0 lo quita), casilla "Caduca pronto" (`caducaPronto`) y "Quitar". "Añadir" con un buscador de ingredientes del catálogo (`<input list>` + `<datalist>` o lista filtrada) y cantidad. Sección "Básicos que doy por tenidos" con un interruptor por ingrediente `basico`: apagado = `despensa[id] = 0` (el núcleo lo comprará), encendido = quita la entrada.

- [ ] **Step 1: Tests**: añadir "Lentejas 500" la guarda en `despensa.lentejas === 500`; cantidad 0 la quita; "Caduca pronto" llega a `entradaDesdeEstado(...).caducaPronto`; apagar el básico "Sal" deja `despensa.sal === 0`; un id de `caducaPronto` que no está en la despensa se limpia al quitarla.
- [ ] **Step 2-4:** FAIL → implementar → verde.
- [ ] **Step 5: Commit** `feat(app): pantalla de despensa`.

### Task 4: Precios

**Files:**
- Create: `src/app/datos/precios.ts`, `src/app/pantallas/Precios.tsx`
- Modify: `src/app/pantallas/Mas.tsx`, `src/app/App.tsx` (ruta `#mas/precios`)
- Test: `tests/app/precios.test.ts`, `tests/app/precios-pantalla.test.tsx`

**Interfaces:**
- Produces: `leerEuros(texto: string): number | null` (acepta "1,35", "1.35", "2"; rechaza vacío, negativo, texto, más de 2 decimales); `guardarPrecioUsuario(e: EstadoApp, p: PrecioUsuario): EstadoApp` (sustituye el de mismo `cadena`+`ingrediente`); `quitarPrecioUsuario(e, cadena, ingrediente)`; `importarPreciosPersonales(texto: string, cat: Catalogo): { precios: PrecioLector[]; errores: string[]; fecha: string | null }` (JSON.parse con try → `leerPreciosPersonales`; `fecha` = la más reciente).

Pantalla: aviso fijo "Precio online; en tienda puede cambiar." Buscador de ingrediente → por cada cadena de `ajustes.cadenas`: precio vigente con su fuente (`ofertasEnCadenas` del núcleo; "precio tuyo", "leído el dd/mm", "estimado", "orientativo", "sin precio") y "Corregir" (euros + cantidad del envase en la unidad del ingrediente, `fecha = hoy`). Bloque "Precios leídos en tu ordenador": explica `pnpm precios` en una frase con enlace al README del repo, botón "Importar archivo de precios" (`<input type="file" accept="application/json,.json">`, límite 5 MB) que sustituye `preciosPersonales` solo si `precios.length > 0`, y muestra "Importados {n} precios (del dd/mm)." o los errores; "Quitar precios importados".

- [ ] **Step 1: Tests**: `leerEuros` con los 5 casos de Review Focus 5; `guardarPrecioUsuario` sustituye; `importarPreciosPersonales` con archivo válido (crear con `crearArchivoPrecios` del núcleo), con JSON roto ("No se ha podido leer el archivo."), con otro formato (error del núcleo) → precios intactos (Review Focus 2); pantalla: importar con un `File` falso actualiza el recuento y quita el aviso "Precios orientativos…" de Semana; archivo > 5 MB → "El archivo es demasiado grande.".
- [ ] **Step 2-4:** FAIL → implementar → verde.
- [ ] **Step 5: Commit** `feat(app): pantalla de precios e importación del lector personal`.

### Task 5: Tus datos, avisos legales y créditos

**Files:**
- Create: `src/app/pantallas/Datos.tsx`
- Modify: `src/app/pantallas/Mas.tsx`, `src/app/App.tsx` (ruta `#mas/datos`), `README.md` (sección "Tus datos")
- Test: `tests/app/datos.test.tsx`

Pantalla "Tus datos": "Descargar copia" (`exportarEstado` → `Blob` → `<a download="menu-semanal-{hoy}.json">` con `URL.createObjectURL`, revocado después); "Cargar copia" (archivo ≤ 5 MB → `importarEstado`; si `estado === null` muestra los errores y no toca nada; si no, diálogo "Esto sustituye todo lo que tienes en este navegador." → al confirmar, reemplaza el estado y muestra los errores no fatales). "Avisos": precios orientativos y online; alérgenos "revisa siempre la etiqueta"; dietas terapéuticas informan, no prescriben; no es asesoría. "Créditos": código MIT, recetas CC BY 4.0, enlace al repositorio.

- [ ] **Step 1: Tests**: descargar crea un enlace con `download` que empieza por `menu-semanal-` (URL.createObjectURL falso); cargar una copia válida reemplaza el estado tras confirmar; Review Focus 1: copia cuya semana incumple la alergia de una persona del archivo → la semana se descarta y se avisa; archivo ilegible → errores y estado intacto.
- [ ] **Step 2-4:** FAIL → implementar → verde.
- [ ] **Step 5: Commit** `feat(app): copia de datos, avisos y créditos`.

### Task 6: Pendientes de la revisión del 3a

**Files:** los que toque cada punto; tests junto a los existentes.

Cada punto con su test:
1. M4: un `noMeGusta` desconocido se filtra (con aviso), no descarta a la persona.
2. M5: en `hasta2`, la lista agrupa también por súper ("En Aldi", "En Carrefour") según `oferta.cadena`.
3. M6: generar y comparar no se pisan: mientras uno está en curso, el otro botón está desactivado en ambas pantallas (estado de comparación en el proveedor).
4. M7: tras "Ya he comprado", Rehacer/Cambiar piden confirmación: "Ya compraste esta semana: la lista nueva no tendrá en cuenta lo que compraste." 
5. M8: `hoy` local y recalculado al volver a la pestaña (`visibilitychange`).
6. M9-M11: mensajes de error del motor en español claro sin detalles técnicos; los avisos de validación se muestran una vez y se guardan limpios (al aceptar "Entendido" se reescribe el estado validado); un presupuesto no numérico da error bajo el campo en el asistente.
7. M12: la hoja "Cambiar" muestra los alérgenos de cada alternativa.
8. Con todo sin precio: "Sin precios: el total no cuenta." en vez de "faltan precios de algunos ingredientes"; tras descartar por hogar cambiado, un solo aviso.

- [ ] **Step 1-4:** test que falla → arreglo → verde, punto a punto.
- [ ] **Step 5: Commit** por punto o grupo: `fix(app): …`.

### Comprobación final (controlador)
`pnpm test && pnpm typecheck && pnpm build`; navegador real (preview) a 390 y 1440, claro y oscuro: abrir receta, mover, como fuera, despensa, corregir un precio, importar un `precios-personales.json` generado con `crearArchivoPrecios`, descargar y cargar copia; consola limpia.
