# Menú semanal — diseño

Fecha: 2026-12-05 · Estado: aprobado por Marcos (2026-12-05) · Nombre del proyecto provisional: `menu-semanal`

Investigación de base: `docs/investigacion/00-resumen.md` (y 01, 02, 03).

## 1. Qué es y por qué

App web instalable (PWA), **de código abierto**, que planifica la semana de comidas de un hogar en España:
desayunos, comidas y cenas que respetan alergias, dietas y gustos de cada persona y un **presupuesto**,
y genera la **lista de la compra con precios reales y fechados por supermercado**, diciendo dónde sale más barato.

Por qué (Marcos): publicarla en GitHub como proyecto propio y enseñarla en **menu.marcosvil.com**. Tiene que ser
claramente mejor que lo que existe (Mealie, Tandoor, Mealime —cerrada—, Eat This Much, CestaChef, Yuma…).

Hueco que cubre (ver 01-competencia §6.2): presupuesto como restricción real con precio real y fechado,
coste por ración, los 14 alérgenos como regla que nunca se rompe, comensales con restricciones distintas en la
misma comida, despensa + sobras + cocinar por tandas dentro del plan, temporada, datos exportables.

## 2. Objetivos, no-objetivos, anti-objetivos

**Objetivos**
- Generar una semana válida en < 2 s en un móvil medio, sin conexión.
- Cero menús que incumplan una alergia o dieta declarada (comprobado por un validador independiente).
- Lista de la compra en envases enteros, con coste total, coste por ración y súper recomendado.
- Precios de Carrefour, Aldi, Alcampo, Lidl y Eroski actualizados cada semana de forma automática.

**No-objetivos (v1)**
- Cuentas, servidor propio, sincronización entre dispositivos.
- Recetas generadas por IA, chat, fotos por IA.
- Pedido directo a la tienda online del súper.
- Dietas que exigen datos con licencia (low-FODMAP) o certificación (kosher completo).

**Anti-objetivos (aunque funcione, sería un fracaso)**
- Cualquier IA dentro de la app.
- Decir que un plato es "seguro" para una alergia. Se dice "no detectamos X según nuestros datos".
- Leer rutas prohibidas por `robots.txt`, saltar protecciones anti-bot o publicar catálogos completos de un súper.
- Rastreo, analítica de terceros, anuncios, muros de pago.
- Que el usuario pierda sus datos (siempre exportables).

## 3. Restricciones

- **Solo estático**: GitHub Pages + dominio `menu.marcosvil.com` (CNAME en la DNS de OVH → `marcosvil01.github.io`, archivo `CNAME` en el sitio, HTTPS de GitHub).
- Todos los datos del usuario viven en su navegador (IndexedDB). Nada sale del dispositivo; el ticket de Mercadona se procesa en local.
- Repo público en GitHub como **marcosvil01**, commits sin firma de IA.
- Licencias: código MIT; recetas propias CC BY 4.0; nutrición de CIQUAL (licencia abierta francesa, confirmar versión) y USDA FoodData Central (CC0) con atribución. BEDCA no se usa sin permiso de AESAN.
- Aviso visible: precios orientativos con fuente y fecha; alérgenos: "revisa siempre la etiqueta"; dietas terapéuticas informan, no prescriben.
- No es asesoría jurídica: condiciones de uso de las webs de los súpers sin leer (pendiente, ver §9).

## 4. Enfoques considerados

| Enfoque | Qué es | Pega | Decisión |
|---|---|---|---|
| **A. PWA estática + precios por fichas públicas + tickets** | Lector semanal de los datos schema.org de fichas de producto permitidas; Mercadona/Dia por ticket o a mano | Mercadona y Dia sin precio automático; precio online puede diferir de la tienda | **Elegido** por Marcos |
| B. Leer las API internas de los súpers | Lo que hacen los proyectos libres con Mercadona | `robots.txt` de Mercadona prohíbe `/api`; se rompe; riesgo legal público | Descartado |
| C. App con servidor (Supabase, como MacroLife) | Cuentas, sincronización | Coste y mantenimiento; datos de salud a proteger; no cabe en Pages | Descartado para v1 |
| Integrarla en MacroLife | Reutilizar objetivos de macros | MacroLife es privada y personal; esta es pública | Descartado |

Comprobado el 2026-12-05: Carrefour y Aldi publican `Product`/`Offer` con precio en JSON-LD en fichas permitidas (Carrefour además `gtin13`); Alcampo también (comprobado después); Lidl y Eroski permiten las fichas (precio en JSON-LD sin comprobar); Mercadona sirve la ficha vacía (precio solo vía `/api`, prohibida); Dia responde 403.

## 5. Cómo funciona (lo decidido)

### 5.1 Pantallas
1. **Primera vez (asistente, 2-3 min)**: comensales (nombre, adulto/niño + edad, factor de ración), por persona alergias (14 UE, "alergia — nunca" vs "evitar si se puede"), dietas, "no me gusta"; presupuesto semanal; súpers que tienes cerca; qué comidas planificar (desayuno/comida/cena, días que se come fuera o táper); tiempo máximo de cocina entre semana y finde; código postal (solo para mostrar la zona del precio).
2. **Semana**: rejilla 7 días × franjas. Cada hueco: plato, raciones, coste, iconos de alérgenos. Acciones: cambiar (3 alternativas equivalentes en coste y restricciones), fijar, mover (arrastrar), marcar "como fuera", regenerar lo no fijado. Barra: coste semanal vs presupuesto, equilibrio (legumbre/pescado/verdura de la semana). "Por qué este plato" (precio, temporada, aprovecha X de la despensa o del paquete de ayer).
3. **Lista de la compra**: por súper recomendado o modo "un solo súper", agrupada por sección, envases enteros (p. ej. "pechuga 500 g ×1 — usas 420 g"), precio + fuente + fecha, tachar, sobrante → despensa al terminar. Copiar como texto (WhatsApp) e imprimir.
4. **Receta**: ingredientes escalados, pasos, alérgenos por peor caso, nutrición por ración, coste por ración, modo cocina (pantalla encendida con Wake Lock).
5. **Despensa**: lo que hay, cantidad, caducidad; básicos asumidos (sal, aceite, especias) con interruptor.
6. **Precios**: ver/corregir el precio de cualquier ingrediente por súper; importar ticket digital de Mercadona (PDF).
7. **Ajustes**: perfil, exportar/importar todo (JSON), borrar datos, avisos legales, créditos de datos.

Móvil primero, claro/oscuro, accesible (teclado, lector de pantalla, contraste AA).

### 5.2 Datos que trae la app (en el repo, revisables)
- **Ingredientes canónicos** (~300): unidad base, densidad / peso por unidad, alérgenos por nivel (contiene / puede contener / desconocido), etiquetas de dieta, sección del súper, conservación, meses de temporada (calendario MAPA), nutrición por 100 g (CIQUAL/USDA), sustitutos.
- **Recetas** (~150 de cocina casera española: ~25 desayunos, ~125 comidas/cenas): ingredientes en cantidades canónicas, pasos, tiempo, raciones, si admite tanda/congelar, variantes por persona (p. ej. pasta sin gluten). Alérgenos y nutrición **calculados**, nunca escritos a mano. Redactadas con ayuda y **revisadas por una persona**; un script valida cada receta.
- **Mapeo ingrediente → producto por súper** (1-3 productos por ingrediente y cadena, URL de la ficha, formato).
- **Precios** (`precios/<cadena>.json`): ingrediente, producto, formato, precio, €/kg, fecha; histórico semanal.

### 5.3 Generador del menú (sin IA)
- Paso 1, filtro duro determinista: fuera recetas con alérgeno "alergia" (incluido "desconocido" y "puede contener"), dieta incompatible, "no me gusta", tiempo excedido.
- Paso 2, optimización entera (HiGHS en WebAssembly, en un Web Worker): recetas × huecos, compra en envases enteros. Duro: un plato por hueco, presupuesto ≤ límite. Blando con pesos: coste, variedad (sin repetir plato en 7 días, rotación de proteínas), frecuencias orientativas (legumbre 2-4/sem, pescado 2-3/sem), aprovechar paquetes entre días, usar lo que caduca de la despensa, temporada, tandas/sobras (cocinar 1 vez, comer 2).
- Comensales distintos: un plato base para todos con variante por persona cuando haga falta; si no existe variante compatible, se elige otro plato.
- Paso 3, validador independiente vuelve a comprobar alérgenos/dietas del resultado; si falla, no se muestra.
- Si no hay solución: decir qué lo impide ("con este presupuesto el mínimo es 43 €", "solo hay 4 cenas veganas sin frutos secos de < 20 min").
- Respaldo si HiGHS falla: heurística voraz + búsqueda local.

### 5.4 Lector de precios (GitHub Actions, semanal)
- Recorre solo las URL del mapeo; comprueba `robots.txt` antes; 1 petición cada ≥ 3 s; user-agent con nombre del proyecto y URL del repo; sin imágenes.
- Lee `Product`/`Offer` del JSON-LD; si falta o cambia el formato, conserva el último precio y lo marca como antiguo (> 21 días).
- Publica JSON con diferencias en el repo; un aviso (issue automático) si una cadena falla entera.
- Herramienta de apoyo para crear el mapeo: busca candidatos en los sitemaps públicos por nombre y una persona confirma.
- Si Carrefour bloquea las IP de GitHub, el mismo script se ejecuta en el VPS de Marcos y sube el JSON.
- Mercadona: importar el PDF del ticket digital en el navegador (pdf.js), emparejar líneas con ingredientes, guardar precio propio. Dia y el resto: precio a mano. Ingredientes sin precio: precio orientativo propio marcado como tal.

### 5.5 Calidad
- Tests unitarios del generador, cálculo de envases, alérgenos, parser de tickets y lector de JSON-LD (fixtures guardados, sin red).
- Prueba de propiedades: miles de perfiles aleatorios → 0 violaciones de alérgenos/dieta.
- Pruebas end-to-end (Playwright) del flujo completo en móvil y escritorio, claro y oscuro.
- CI en cada push; despliegue a Pages desde el código.
- Política de seguridad de contenido estricta, sin scripts de terceros, fuentes alojadas.

### 5.6 Decisiones tomadas tras la revisión del constructor (llamadas de Claude, revisables)
- **Dietas v1**: vegetariana, vegana, pescetariana, sin gluten (celiaquía, solo filtra y avisa), sin lactosa (distinta de alergia a la leche, que va por alérgenos), halal ("ingredientes compatibles, no certificado"), embarazo (exclusiones y avisos AESAN), niños de ≥ 1 año (raciones por edad, sin frutos secos enteros < 5 años). Fuera de v1: keto, diabetes, low-FODMAP, kosher.
- **Nutrición**: se muestra y equilibra (blando), sin objetivos de kcal/proteína duros en v1. Objetivo de kcal opcional en v2.
- **Varios súpers**: el usuario elige "un solo súper" (por defecto) o "mezclar hasta 2". Se resuelve el modelo una vez por cadena o par de cadenas disponibles (pocas combinaciones) y se muestra la comparativa ("en Carrefour 61 €, en Aldi 57 €, Aldi + Alcampo 54 €").
- **Precio para cadenas sin lector (Mercadona, Dia…)**: mediana del producto equivalente en las cadenas con lector, marcado "estimado". Cuenta para el presupuesto, con la etiqueta visible. Se sustituye por el precio real en cuanto el usuario importa un ticket o lo escribe.
- **Mapeo ingrediente → producto**: un script propone candidatos desde los sitemaps; se elige por regla (marca blanca, formato más habitual) y una persona revisa una muestra.
- **Alcampo**: comprobado el 2026-12-05, su ficha trae `Offer` con precio en JSON-LD (1,95 € en la prueba). Las tres cadenas de v1 están confirmadas.
- **Ticket de Mercadona**: aplazado a v2 (Marcos, 2026-12-05); se hará con un PDF real. En v1 la pantalla Precios no importa tickets (§5.1.6, §5.4 quedan para v2 en esa parte).
- **Revisión del contenido** (Marcos): Claude prepara borradores + validador; Marcos revisa recetas por tandas de 20-30.
- **Condiciones de uso** (Marcos): el lector se construye, pero no se ejecuta en público hasta revisar las condiciones de uso de cada web; si una lo prohíbe, esa cadena pasa a precio a mano.

## 6. Fases
1. **v1** — todo lo de §5 con Carrefour, Aldi y Alcampo automáticos + precios a mano + estimados para Mercadona/Dia. Sin importar tickets.
2. **v1.1** — Lidl y Eroski (si su JSON-LD trae precio); histórico de precios y "esta semana baja X".
3. **v2** — importar ticket digital de Mercadona (PDF, en local); editor de recetas propias e importar por URL (schema.org/Recipe); Open Prices (leer y aportar); escáner de código de barras; compartir lista por enlace.

## 7. Lo que se deja al constructor
Framework de UI y librerías concretas (base sugerida, la que Marcos ya usa: React + Vite + TypeScript + Tailwind, pnpm), formato de los archivos de datos, estructura de carpetas, pesos del optimizador, diseño visual (pasar skills de diseño: taste/impeccable), nombre definitivo.

## 8. Cómo se verifica que está hecho
- Flujo completo en menu.marcosvil.com: asistente → semana → lista → tachar → despensa, sin conexión tras la primera carga.
- Generación < 2 s en móvil medio (perfil de Chrome con CPU ×4 más lenta).
- 0 violaciones en la prueba de propiedades.
- ≥ 90 % de productos mapeados con precio de < 8 días en Carrefour, Aldi y Alcampo.
- Lighthouse ≥ 90 en rendimiento, accesibilidad y buenas prácticas.

## 9. Pendiente y riesgos
- Formato real del ticket digital de Mercadona (v2, necesita un PDF de ejemplo).
- Precio en JSON-LD de Lidl y Eroski sin comprobar (Alcampo comprobado).
- Condiciones de uso de cada web sin leer.
- Licencia exacta de CIQUAL.
- Precio online ≠ precio en tienda física; se avisa en la UI.

## 10. Cambio del 2026-12-05 tras leer las condiciones de uso (sustituye a lo dicho sobre el lector en §2, §5.2, §5.4, §5.6 y §6)
Detalle en `docs/investigacion/04-condiciones-uso.md`. Aldi ("fines privados", sin reproducir ni mostrar sin permiso escrito) y Alcampo ("uso personal y sin ningún fin comercial", sin servicios derivados) prohíben publicar sus precios; Carrefour no deja leer sus condiciones a programas. Alcampo además bloquea a los clientes que no son navegador ("Request blocked").
- **No se publican precios de ninguna cadena** (ni en el repo ni en menu.marcosvil.com). No hay GitHub Action de precios.
- **Lector personal**: programa de línea de órdenes (`pnpm precios`) que cada persona ejecuta en su ordenador, para sí misma. Cadenas: **Aldi y Carrefour**. Mismas reglas de §5.4 (robots.txt, ≥ 3 s, user-agent identificable, sin imágenes, sin saltar bloqueos: un 403/429 detiene esa cadena). Escribe `precios-personales.json` (fuera de git) que la app importa (plan 3).
- **Alcampo, Mercadona, Dia**: sin mapeo de productos → precio estimado (mediana de las cadenas con precio) o a mano.
- **Web pública sin precios importados**: precios que escribe el usuario + precios orientativos propios por ingrediente (estimación nuestra, marcada). Sin precios reales, la comparativa entre súpers no es fiable y la UI lo dice.
- El código (lector incluido) se publica con licencia MIT; el README avisa: úsalo solo para ti y respeta las condiciones de cada web.
- Vía para precios públicos en el futuro: permiso escrito de cada cadena u Open Prices (v2).
- §8 "≥ 90 % de productos mapeados con precio de < 8 días" se mide sobre una ejecución del lector personal.
