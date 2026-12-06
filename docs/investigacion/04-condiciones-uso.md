# 04 - Condiciones de uso y robots.txt de las cadenas (leído el 2026-12-05)

No es asesoría jurídica. Lectura de las páginas públicas, sin ejecutar ningún lector.

| Cadena | robots.txt (fichas de producto) | Condiciones de uso | Conclusión con la regla del diseño (§5.6: "si una lo prohíbe, esa cadena pasa a precio a mano") |
|---|---|---|---|
| Carrefour | Permitidas (`/supermercado/<slug>/R-<id>/p`); ojo a `Disallow: /*-vendido-por-carrefour*` y `/*-euros-a-*`. Sin Crawl-delay. | **Sin leer**: aviso legal, home y sitemaps responden 403 a lectores automáticos (muro anti-bot). | No se puede comprobar; el diseño prohíbe saltar protecciones anti-bot. Pendiente de leer a mano en un navegador. |
| Aldi | Permitidas (`/producto/<slug>-<id>.html`). Sitemap de productos: `https://www.aldi.es/sitemaps/.aldi-nord-sitemap-products.xml`. | `https://www.aldi.es/nota-legal.html`: §3.4 uso "siempre con fines privados", sin "fines comerciales"; §5.2 contenidos no pueden ser "copiados, reproducidos, distribuidos… mostrados" "sin el previo consentimiento por escrito de ALDI". Ninguna cláusula sobre robots o scraping. Precio por región (península, Baleares y Canarias distintos). | Publicar sus precios en un repo y una web pública = reproducir y mostrar a terceros → **prohibido sin permiso escrito**. Uso privado sí encaja. |
| Alcampo | Permitidas (`/products/<slug>/<id>`); comentario del propio robots: "Máxima apertura para mapeo de entidades y recolección de datos de rastreo". Sitemaps de productos `sitemap-products-part1/2.xml` (> 10 MB). | `https://www.compraonline.alcampo.es/content/aviso-legal`: §4.1 "exclusivo uso personal y sin ningún fin comercial", no "distribuir… con fines públicos"; §6.5 no "crear nuevos productos o servicios derivados de la información obtenida", "sin que pueda hacerlo extensivo a terceras personas". Contacto: atencioncliente@alcampo.es. Precio de la ficha puede ser de folleto (promoción). | Publicar sus precios = distribuir y crear un servicio derivado → **prohibido sin permiso**. Uso personal sí encaja. |

## Qué cambia
- El lector público semanal (GitHub Actions publicando `precios/<cadena>.json`) choca con las condiciones de Aldi y Alcampo, y Carrefour no se puede leer sin saltar su muro.
- El uso **personal** (cada persona consulta precios para sí misma) sí encaja en el texto de Aldi y Alcampo.
- Vía limpia para precios públicos: permiso por escrito de cada cadena.

## Prueba real del lector personal (2026-12-06)
`pnpm precios` con 2 fichas reales: **Aldi** leída (precio correcto). **Carrefour** respondió como bloqueo al cliente de Node (curl sí recibió la ficha el día anterior): el lector paró sin insistir, como manda §10. En la práctica, hoy la cadena automática es solo Aldi; Carrefour se queda en el código por si deja de bloquear, y si no, precio a mano o estimado.
