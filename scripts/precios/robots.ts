// Lector de robots.txt (RFC 9309): decide si un agente puede pedir una ruta.

type Regla = { permite: boolean; patron: string };
type Grupo = { agentes: string[]; reglas: Regla[] };

function leerGrupos(texto: string): Grupo[] {
  const grupos: Grupo[] = [];
  let actual: Grupo | null = null;
  let enAgentes = false; // true mientras solo llevamos líneas User-agent seguidas
  for (const cruda of texto.split(/\r?\n/)) {
    const linea = cruda.replace(/#.*/, '').trim();
    const i = linea.indexOf(':');
    if (i < 0) continue;
    const clave = linea.slice(0, i).trim().toLowerCase();
    const valor = linea.slice(i + 1).trim();
    if (clave === 'user-agent') {
      if (!actual || !enAgentes) {
        actual = { agentes: [], reglas: [] };
        grupos.push(actual);
      }
      actual.agentes.push(valor.toLowerCase());
      enAgentes = true;
    } else if (clave === 'allow' || clave === 'disallow') {
      enAgentes = false;
      // Disallow vacío no bloquea nada; Allow vacío tampoco aporta.
      if (actual && valor) actual.reglas.push({ permite: clave === 'allow', patron: valor });
    }
  }
  return grupos;
}

function aRegExp(patron: string): RegExp {
  const fin = patron.endsWith('$');
  const cuerpo = (fin ? patron.slice(0, -1) : patron)
    .split('*')
    .map((t) => t.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${cuerpo}${fin ? '$' : ''}`);
}

/** `ruta` = pathname + search de la URL. */
export function permitido(robotsTxt: string, agente: string, ruta: string): boolean {
  const grupos = leerGrupos(robotsTxt);
  const nombre = agente.toLowerCase();
  const propios = grupos.filter((g) => g.agentes.includes(nombre));
  const aplican = propios.length ? propios : grupos.filter((g) => g.agentes.includes('*'));

  let mejor = -1;
  let permite = true;
  for (const { permite: p, patron } of aplican.flatMap((g) => g.reglas)) {
    if (!aRegExp(patron).test(ruta)) continue;
    const largo = patron.replace(/\*/g, '').replace(/\$$/, '').length;
    if (largo > mejor || (largo === mejor && p)) {
      mejor = largo;
      permite = p;
    }
  }
  return permite;
}
