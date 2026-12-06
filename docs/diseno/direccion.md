# Dirección visual (2026-12-06)

Repartida con la skill taste (`start.mjs deal --page software --trade saas`), no elegida a ojo. Es una app de uso diario, no una landing: de la skill se toman la paleta, la tipografía y el radio; sus reglas de "una sección por pantalla" no aplican a pantallas de herramienta.

- **Paleta `cool-white-slate`** ("Frost and slate"): fondo blanco roto y acento verde azulado. Encaja con comida fresca y con una herramienta tranquila de casa; nada de violeta.
- **Tipo `host`**: Host Grotesk (texto y títulos, 400/500) + JetBrains Mono solo para cifras alineadas si hace falta. Fuentes alojadas en la propia web (`@fontsource-variable/host-grotesk`), nunca de Google en tiempo de ejecución.
- **Radio `round`** (app de consumo).

## Tokens

| Token | Claro | Oscuro |
|---|---|---|
| `--c-fondo` | `#f7f9fa` | `#1f3038` |
| `--c-superficie` | `#ecf0f2` | `#2c3c44` |
| `--c-tinta` | `#1f3038` | `#f7f9fa` |
| `--c-tenue` | `#5d6b72` | `#9ea7ab` |
| `--c-acento` | `#0d7480` | `#5fc4cf` |
| `--c-acento-tinta` | `#ffffff` | `#1f3038` |
| `--c-aviso` | `#9a5b00` | `#f0b45a` |
| `--c-peligro` | `#b3261e` | `#f2948e` |

El oscuro parte de los `--p-inv-*` de la paleta; su acento es el mismo tono aclarado para contraste AA sobre `#1f3038` (comprobar en el plan 3b con el navegador). `--c-aviso` y `--c-peligro` son de la app (avisos de precio antiguo y alérgenos), no de la paleta.

## Reglas de interfaz
- Móvil primero (390 px); navegación inferior fija con 3 destinos; objetivos táctiles ≥ 44 px.
- Botones: un solo estilo principal (acento) y uno secundario (superficie); sube 1 px al pasar el ratón y se hunde al pulsar; foco visible.
- Alérgenos como texto ("contiene: gluten, huevo"; "puede contener: frutos de cáscara"), nunca solo color ni icono, y nunca "seguro".
- Movimiento solo de respuesta (hover, pulsar, abrir hoja); `prefers-reduced-motion` lo quita.
- Pulido final con la skill impeccable y comprobación en navegador real a 390/768/1440, claro y oscuro (plan 3b).
