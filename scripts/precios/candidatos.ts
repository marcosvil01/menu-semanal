// Propone URLs de producto para cada ingrediente a partir de los sitemaps públicos. Todo puro: la red está en scripts/candidatos.ts.
import type { Cadena, Ingrediente } from '../../src/core/types';

export const SITEMAPS: Partial<Record<Cadena, { indice: string; esProducto: (url: string) => boolean }>> = {
  aldi: {
    indice: 'https://www.aldi.es/.aldi-nord-sitemap.xml',
    esProducto: (u) => /\/producto\/[^/]+-\d+\.html$/.test(new URL(u).pathname),
  },
  carrefour: {
    indice: 'https://www.carrefour.es/crs/cdn-static/sitemap-food/index.xml',
    esProducto: (u) => /^\/supermercado\/.+\/R-[^/]+\/p$/.test(new URL(u).pathname),
  },
};

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function extraerLocs(xml: string): { tipo: 'indice' | 'urls'; locs: string[] } {
  const locs = [...xml.matchAll(/<loc>\s*([^<]*?)\s*<\/loc>/g)].map((m) => m[1]!.replace(/&(amp|lt|gt|quot|apos);/g, (_, e: string) => ENTIDADES[e]!));
  return { tipo: /<sitemapindex[\s>]/.test(xml) ? 'indice' : 'urls', locs };
}

const tokens = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);

// Último segmento con nombre: en Carrefour la ruta acaba en /<slug>/R-<id>/p.
function slugDe(url: string): string {
  const segmentos = new URL(url).pathname.split('/').filter((s) => s && s !== 'p' && !/^R-/.test(s));
  return segmentos.at(-1) ?? '';
}

export function proponerCandidatos(urls: string[], ingredientes: Ingrediente[], max = 3): Record<string, string[]> {
  const slugs = urls.map((url) => ({ url, tokens: tokens(slugDe(url)) }));
  const salida: Record<string, string[]> = {};
  for (const ing of ingredientes) {
    const buscados = tokens(ing.nombre).filter((t) => t.length >= 3);
    salida[ing.id] =
      buscados.length === 0
        ? []
        : slugs
            .filter((s) => buscados.every((t) => s.tokens.includes(t)))
            .map((s) => ({ url: s.url, sobran: s.tokens.filter((t) => !buscados.includes(t)).length }))
            .sort((a, b) => a.sobran - b.sobran || a.url.localeCompare(b.url))
            .slice(0, max)
            .map((c) => c.url);
  }
  return salida;
}
