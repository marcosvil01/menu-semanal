# menu-semanal

Planificador de menú semanal. El núcleo (TypeScript) elige recetas para la semana
resolviendo un problema de optimización entera con [HiGHS](https://highs.dev)
(WebAssembly), de modo que corre igual en el navegador y en Node.

## Uso

```
pnpm install
pnpm test        # tests (vitest)
pnpm typecheck   # tsc --noEmit
pnpm catalogo    # genera public/data/catalogo.json
pnpm precios     # lee precios de las fichas y escribe precios-personales.json
pnpm candidatos aldi  # propone URLs de producto (también carrefour)
```

## Precios personales

`pnpm precios` visita las fichas de producto de Aldi y Carrefour (una a una, con 3 s entre
peticiones) y guarda el último precio de cada producto en `precios-personales.json`. Cada
ejecución actualiza ese archivo y muestra, por cadena, cuántos precios se han leído, los
fallos y qué porcentaje de productos tiene precio de esta semana.

- **Úsalo solo para ti y respeta las condiciones de cada web.** Las de Carrefour no se han
  podido leer: léelas tú en un navegador. El lector respeta el `robots.txt`, se identifica con
  su propio User-Agent y se detiene en esa cadena si recibe un bloqueo (401, 403, 429, 451 o
  cualquier error 5xx).
- **No publiques los precios obtenidos**: `precios-personales.json` está en `.gitignore` y
  no debe subirse a git, ni a `data/` ni a `public/`.
- Alcampo no se lee porque bloquea a los programas.
- La importación del archivo en la app llegará con la app (plan 3); hasta entonces el archivo
  solo se genera.

Opción `--productos <archivo.json>`: usa una lista de productos propia en lugar de `data/`
(los precios de los demás productos de `data/` se conservan).

`pnpm candidatos <aldi|carrefour>` también pide páginas a la web (el `robots.txt` y los
sitemaps públicos, con las mismas pausas y la misma parada ante bloqueos) y escribe
`candidatos-<cadena>.json` con hasta 3 URLs de producto posibles por ingrediente, para que las
revises a mano. No lo publiques: está en `.gitignore`.

## Tus datos

La app no tiene servidor: tus personas, tu semana, tu despensa y tus precios se guardan solo en
este navegador (IndexedDB) y no se envían a ningún sitio. En Más > Tus datos puedes descargar una
copia (`menu-semanal-<fecha>.json`) y cargarla después, en este u otro navegador; cargarla
sustituye lo que hubiera. Si borras los datos del navegador sin copia, se pierden.

## Publicar

La web se publica gratis en GitHub Pages, en `https://menu.marcosvil.com`. Todo está preparado
en el repositorio (`.github/workflows/ci.yml`, `.github/workflows/pages.yml` y `public/CNAME`);
solo faltan estos pasos tuyos, en este orden:

0. Fusiona el trabajo en `main`: la web se publica desde `main` (la rama de trabajo ya está
   fusionada; comprueba que `main` tiene todo antes de subirlo).
1. En GitHub, crea el repositorio **público** `marcosvil01/menu-semanal`. No marques "Add a README"
   ni ningún otro archivo: tiene que estar vacío.
2. Verifica el dominio **antes de tocar el DNS del subdominio**. Es obligatorio: evita que otra
   cuenta de GitHub reclame `menu.marcosvil.com`. En GitHub, Settings de tu cuenta → Pages →
   Add a verified domain → `marcosvil.com`. GitHub te muestra un registro TXT llamado
   `_github-pages-challenge-marcosvil01` con un valor. Créalo en OVH (zona DNS de `marcosvil.com`,
   tipo TXT, subdominio `_github-pages-challenge-marcosvil01`, y como valor el que te dio GitHub) y
   pulsa Verify. Puede tardar en propagarse; si falla, espera un rato y vuelve a pulsar.
3. En la carpeta del proyecto, conéctalo y sube `main`:
   ```
   git remote add origin https://github.com/marcosvil01/menu-semanal.git
   git push -u origin main
   ```
4. En el repositorio, ve a Settings → Pages → Source y elige **GitHub Actions**.
5. En OVH, en la zona DNS de `marcosvil.com`, añade un registro `CNAME`: subdominio `menu`,
   destino `marcosvil01.github.io.` (con el punto final).
6. En Settings → Pages → Custom domain escribe `menu.marcosvil.com` y guarda. Cuando GitHub
   termine de comprobar el DNS, marca **Enforce HTTPS**.

Notas:

- El primer despliegue tarda unos minutos. Lo ves en la pestaña Actions, en "Publicar en GitHub Pages".
- El certificado HTTPS puede tardar hasta 24 horas en estar listo. Hasta entonces "Enforce HTTPS"
  aparece desactivado.
- Cada `git push` a `main` vuelve a publicar la web, pero antes pasa el tipado, los tests y las pruebas con navegador (e2e): si fallan, no se despliega.
- El archivo `public/CNAME` es solo informativo: con despliegue por Actions manda el dominio que configures en Settings → Pages.
- Las pruebas completas (con navegador) corren en cada push y en cada pull request (`ci.yml`).

### Si una versión publicada se rompe

Publicar un arreglo basta: quien ya tiene la web abierta ve la franja «Hay una versión nueva. Recargar»
(también si la app falla al pintar, con el aviso «Algo ha fallado.»), y en la siguiente visita se descarga
sola. Si ni así se recupera (el service worker viejo sigue sirviendo la versión rota), sube un `public/sw.js`
de emergencia como el de abajo y vuelve a publicar. Se instala al momento, borra las cachés `menu-*`
y se da de baja: la siguiente carga va a la red. Mientras ese archivo siga publicado, lo que registra la web
es el de emergencia (no hay service worker normal ni modo sin conexión), y las pruebas e2e de offline y de
actualización se saltan para no bloquear el despliegue.

```js
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('menu-')) await caches.delete(k);
  await self.registration.unregister();
})()));
```

No lo crees por adelantado: `pnpm build` genera `dist/sw.js` solo si no hay ya uno copiado de `public/`, y ese de
emergencia manda sobre el normal. Para volver a la normalidad, cuando la web se haya recuperado, hay que borrar
`public/sw.js` y publicar de nuevo.

## Licencia

MIT
