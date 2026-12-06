// pnpm exec tsx scripts/iconos.ts: genera los PNG de public/ a partir de public/icono.svg (se ejecuta una vez; los PNG van a git).
// Hace falta Chromium: pnpm exec playwright install chromium
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const FONDO = '#0d7480'; // el del icono: el maskable lleva este color a sangre
const svg = fs.readFileSync(path.join(PUBLIC, 'icono.svg'), 'utf8');
const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

// El icono "any" ocupa todo el lienzo (con sus esquinas redondeadas transparentes); el maskable lo lleva al 80 % centrado,
// dentro de la zona segura, sobre el color de fondo sin transparencia (el sistema aplica la máscara).
const casos = [
  { archivo: 'icono-192.png', lado: 192, escala: 1, fondo: null },
  { archivo: 'icono-512.png', lado: 512, escala: 1, fondo: null },
  { archivo: 'icono-maskable-512.png', lado: 512, escala: 0.8, fondo: FONDO },
] as const;

const navegador = await chromium.launch();
try {
  for (const { archivo, lado, escala, fondo } of casos) {
    const pagina = await navegador.newPage({ viewport: { width: lado, height: lado } });
    const interior = Math.round(lado * escala);
    await pagina.setContent(
      `<body style="margin:0;width:${lado}px;height:${lado}px;display:grid;place-items:center;background:${fondo ?? 'transparent'}">` +
        `<img src="${dataUrl}" width="${interior}" height="${interior}" style="display:block"></body>`,
    );
    await pagina.waitForFunction('document.images[0].complete'); // el código se evalúa en el navegador
    const png = await pagina.screenshot({ omitBackground: fondo === null, type: 'png' });
    fs.writeFileSync(path.join(PUBLIC, archivo), png);
    await pagina.close();
    console.log(`${archivo} ${lado}x${lado}`);
  }
} finally {
  await navegador.close();
}
