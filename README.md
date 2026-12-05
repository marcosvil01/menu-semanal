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
```

## Licencia

MIT
