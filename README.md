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
```

## Precios personales

`pnpm precios` visita las fichas de producto de Aldi y Carrefour (una a una, con 3 s entre
peticiones) y guarda el último precio de cada producto en `precios-personales.json`. Cada
ejecución actualiza ese archivo y muestra, por cadena, cuántos precios se han leído, los
fallos y qué porcentaje de productos tiene precio de esta semana.

- **Solo para uso personal.** Respeta el `robots.txt` y las condiciones de cada web, se
  identifica con su propio User-Agent y se detiene en esa cadena si recibe un bloqueo
  (403, 429 o 503).
- **No publiques los precios obtenidos**: `precios-personales.json` está en `.gitignore` y
  no debe subirse a git, ni a `data/` ni a `public/`.
- Alcampo no se lee porque bloquea a los programas.
- Para usar el archivo en la app, impórtalo desde la app (plan 3).

Opción `--productos <archivo.json>`: usa una lista de productos propia en lugar de `data/`.

## Licencia

MIT
