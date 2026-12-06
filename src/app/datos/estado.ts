import {
  ALERGENOS, leerPreciosPersonales, REGLAS_DIETA, validarPlan,
  type Cadena, type Catalogo, type ComidaPlan, type Franja, type Persona, type PrecioLector, type PrecioUsuario, type Resultado,
} from '../../core';

export type Clave = `${0 | 1 | 2 | 3 | 4 | 5 | 6}-${Franja}`;
export interface Ajustes {
  presupuesto: number | null; cadenas: Cadena[]; modoSupers: 'uno' | 'hasta2';
  comidas: Record<Franja, boolean[]>; // 7 valores, lunes primero
  tiempoEntreSemana: number; tiempoFinde: number; codigoPostal: string; tema: 'sistema' | 'claro' | 'oscuro';
}
export interface SemanaGuardada {
  creada: string; lunes: string; cadenas: Cadena[]; resultado: Extract<Resultado, { ok: true }>;
  fijadas: Partial<Record<Clave, string>>; tachados: string[]; comprada: boolean;
}
export interface EstadoApp {
  version: 1; personas: Persona[]; ajustes: Ajustes; semana: SemanaGuardada | null; despensa: Record<string, number>;
  preciosUsuario: PrecioUsuario[]; preciosPersonales: PrecioLector[]; asistenteHecho: boolean;
}

export const CADENAS: readonly Cadena[] = ['carrefour', 'aldi', 'alcampo', 'mercadona', 'dia', 'lidl', 'eroski'];
const FRANJAS: readonly Franja[] = ['desayuno', 'comida', 'cena'];
const TEMAS = ['sistema', 'claro', 'oscuro'] as const;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const CLAVE = /^[0-6]-(desayuno|comida|cena)$/;
const MSG_ILEGIBLE = 'No se han podido leer tus datos guardados; empezamos de cero.';
const MSG_SEMANA = 'Se ha descartado la semana guardada; puedes crearla de nuevo.';

export const ESTADO_INICIAL: EstadoApp = {
  version: 1, personas: [],
  ajustes: {
    presupuesto: null, cadenas: ['aldi'], modoSupers: 'uno',
    comidas: { desayuno: Array(7).fill(false), comida: Array(7).fill(true), cena: Array(7).fill(true) },
    tiempoEntreSemana: 30, tiempoFinde: 60, codigoPostal: '', tema: 'sistema',
  },
  semana: null, despensa: {}, preciosUsuario: [], preciosPersonales: [], asistenteHecho: false,
};

type Obj = Record<string, unknown>;
const esObjeto = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const esTexto = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';
const esNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const esLista = (x: unknown, ok: (v: unknown) => boolean): boolean => Array.isArray(x) && x.every(ok);
const enLista = <T extends string>(lista: readonly T[]) => (x: unknown): x is T => typeof x === 'string' && (lista as readonly string[]).includes(x);
const esCadena = enLista(CADENAS);
const esFranja = enLista(FRANJAS);
const esAlergeno = enLista(ALERGENOS);
const esDieta = (x: unknown) => typeof x === 'string' && Object.hasOwn(REGLAS_DIETA, x);

/** Motivo por el que la persona no vale, o null. */
function motivoPersona(p: unknown, ingredientes: Set<string>): string | null {
  if (!esObjeto(p)) return 'no es una persona';
  if (!Number.isInteger(p.edad) || (p.edad as number) < 1 || (p.edad as number) > 120) return 'la edad debe ser un número entero de 1 a 120';
  if (!esNum(p.racion) || p.racion < 0.3 || p.racion > 2) return 'la ración debe estar entre 0,3 y 2';
  if (!esLista(p.alergias, esAlergeno)) return 'tiene una alergia que no existe';
  if (!esLista(p.evitar, esAlergeno)) return 'tiene un alérgeno a evitar que no existe';
  if (!esLista(p.dietas, esDieta)) return 'tiene una dieta que no existe';
  if (!esLista(p.noMeGusta, (v) => typeof v === 'string' && ingredientes.has(v))) return 'tiene un ingrediente desconocido en lo que no le gusta';
  return null;
}

function leerPersonas(x: unknown, ingredientes: Set<string>, errores: string[]): Persona[] {
  const personas: Persona[] = [];
  const ids = new Set<string>();
  for (const p of Array.isArray(x) ? x : []) {
    const quien = esObjeto(p) && esTexto(p.nombre) ? p.nombre : 'una persona';
    const motivo = !esObjeto(p) ? 'no es una persona'
      : !esTexto(p.id) ? 'le falta el identificador'
        : !esTexto(p.nombre) ? 'le falta el nombre'
          : ids.has(p.id) ? 'su identificador está repetido'
            : motivoPersona(p, ingredientes);
    if (motivo !== null) { errores.push(`Se ha descartado a ${quien}: ${motivo}.`); continue; }
    const o = p as unknown as Persona;
    ids.add(o.id);
    personas.push({ id: o.id, nombre: o.nombre, edad: o.edad, racion: o.racion, alergias: [...o.alergias], evitar: [...o.evitar], dietas: [...o.dietas], noMeGusta: [...o.noMeGusta] });
  }
  return personas;
}

function leerAjustes(x: unknown, errores: string[]): Ajustes {
  const ini = structuredClone(ESTADO_INICIAL.ajustes);
  if (!esObjeto(x)) return ini;
  const minutos = (v: unknown, defecto: number) => (Number.isInteger(v) && (v as number) >= 5 && (v as number) <= 300 ? (v as number) : defecto);
  let presupuesto = ini.presupuesto;
  if (esNum(x.presupuesto) && x.presupuesto >= 0) presupuesto = x.presupuesto;
  else if (esNum(x.presupuesto)) errores.push('Se ha ignorado el presupuesto guardado porque era negativo.');
  const c = esObjeto(x.comidas) ? x.comidas : {};
  for (const f of FRANJAS) {
    if (Array.isArray(c[f]) && c[f].length === 7 && c[f].every((b) => typeof b === 'boolean')) ini.comidas[f] = [...c[f] as boolean[]];
  }
  return {
    presupuesto,
    cadenas: Array.isArray(x.cadenas) && x.cadenas.length >= 1 && x.cadenas.length <= CADENAS.length && x.cadenas.every(esCadena) && new Set(x.cadenas).size === x.cadenas.length ? [...x.cadenas] : ini.cadenas,
    modoSupers: x.modoSupers === 'uno' || x.modoSupers === 'hasta2' ? x.modoSupers : ini.modoSupers,
    comidas: ini.comidas,
    tiempoEntreSemana: minutos(x.tiempoEntreSemana, ini.tiempoEntreSemana),
    tiempoFinde: minutos(x.tiempoFinde, ini.tiempoFinde),
    codigoPostal: typeof x.codigoPostal === 'string' && /^(\d{5})?$/.test(x.codigoPostal) ? x.codigoPostal : ini.codigoPostal,
    tema: TEMAS.find((t) => t === x.tema) ?? ini.tema,
  };
}

const esComidaPlan = (c: unknown): boolean =>
  esObjeto(c) && Number.isInteger(c.dia) && (c.dia as number) >= 0 && (c.dia as number) <= 6 && esFranja(c.franja) && typeof c.receta === 'string'
  && esLista(c.comensales, (m) => esObjeto(m) && typeof m.persona === 'string' && typeof m.variante === 'string' && esNum(m.racion))
  && (c.sobrasDe === undefined || (esObjeto(c.sobrasDe) && Number.isInteger(c.sobrasDe.dia) && esFranja(c.sobrasDe.franja)));

const esCompra = (c: unknown): boolean =>
  esObjeto(c) && typeof c.ingrediente === 'string' && esNum(c.necesidad) && esNum(c.sobrante) && typeof c.sinPrecio === 'boolean'
  && (c.euros === null || esNum(c.euros))
  && esLista(c.envases, (e) => esObjeto(e) && esObjeto(e.oferta) && esNum(e.unidades));

/** La semana guardada, o null si falta algo, no es de esta forma o ya no es válida con las personas y el catálogo actuales. */
function leerSemana(x: unknown, personas: Persona[], cat: Catalogo): SemanaGuardada | null {
  if (!esObjeto(x)) return null;
  const r = x.resultado;
  if (!esTexto(x.creada) || typeof x.lunes !== 'string' || !FECHA.test(x.lunes) || !esLista(x.cadenas, esCadena)
    || !esLista(x.tachados, (t) => typeof t === 'string') || typeof x.comprada !== 'boolean' || !esObjeto(x.fijadas)) return null;
  if (!esObjeto(r) || r.ok !== true || !esLista(r.comidas, esComidaPlan) || !esLista(r.compra, esCompra)
    || !esNum(r.euros) || typeof r.costeIncompleto !== 'boolean' || !esLista(r.avisos, (a) => typeof a === 'string')) return null;

  const recetas = new Set(cat.recetas.map((rc) => rc.id));
  const fijadas: Partial<Record<Clave, string>> = {};
  for (const [k, v] of Object.entries(x.fijadas)) {
    if (!CLAVE.test(k) || typeof v !== 'string' || !recetas.has(v)) return null;
    fijadas[k as Clave] = v;
  }
  try {
    if (validarPlan(r.comidas as ComidaPlan[], personas, cat).length > 0) return null;
  } catch { return null; } // validarPlan no lanza, pero esto es la frontera de confianza
  return {
    creada: x.creada, lunes: x.lunes, cadenas: [...(x.cadenas as Cadena[])], resultado: r as unknown as SemanaGuardada['resultado'],
    fijadas, tachados: [...(x.tachados as string[])], comprada: x.comprada,
  };
}

function leerPreciosUsuario(x: unknown, ingredientes: Set<string>, errores: string[]): PrecioUsuario[] {
  if (!Array.isArray(x)) return [];
  const validos = x.filter((p): p is PrecioUsuario =>
    esObjeto(p) && esCadena(p.cadena) && typeof p.ingrediente === 'string' && ingredientes.has(p.ingrediente)
    && esNum(p.euros) && p.euros > 0 && p.euros < 1000 && esNum(p.cantidad) && p.cantidad > 0
    && typeof p.fecha === 'string' && FECHA.test(p.fecha));
  if (validos.length < x.length) errores.push(`Se han descartado ${x.length - validos.length} precios tuyos que no eran válidos.`);
  return validos.map((p) => ({ cadena: p.cadena, ingrediente: p.ingrediente, euros: p.euros, cantidad: p.cantidad, fecha: p.fecha }));
}

/** Frontera de confianza: lo que viene de IndexedDB o de un archivo puede estar corrupto o manipulado. Nunca lanza. */
export function validarEstado(datos: unknown, cat: Catalogo): { estado: EstadoApp; errores: string[] } {
  if (!esObjeto(datos) || datos.version !== 1) return { estado: structuredClone(ESTADO_INICIAL), errores: [MSG_ILEGIBLE] };
  const errores: string[] = [];
  const ingredientes = new Set(cat.ingredientes.map((i) => i.id));
  const personas = leerPersonas(datos.personas, ingredientes, errores);
  const ajustes = leerAjustes(datos.ajustes, errores);

  let semana: SemanaGuardada | null = null;
  if (datos.semana !== null && datos.semana !== undefined) {
    semana = leerSemana(datos.semana, personas, cat);
    if (!semana) errores.push(MSG_SEMANA);
  }
  const despensa: Record<string, number> = {};
  if (esObjeto(datos.despensa)) {
    for (const [id, n] of Object.entries(datos.despensa)) if (ingredientes.has(id) && esNum(n) && n >= 0) despensa[id] = n;
  }
  const precios = leerPreciosPersonales({ formato: 'menu-semanal/precios', version: 1, generado: '', precios: datos.preciosPersonales ?? [] }, cat);
  errores.push(...precios.errores.map((e) => `Precios personales: ${e}`));

  return {
    estado: {
      version: 1, personas, ajustes, semana, despensa, preciosUsuario: leerPreciosUsuario(datos.preciosUsuario, ingredientes, errores),
      preciosPersonales: precios.precios, asistenteHecho: datos.asistenteHecho === true,
    },
    errores,
  };
}

export function exportarEstado(e: EstadoApp, hoy: string): string {
  return JSON.stringify({ formato: 'menu-semanal/datos', version: 1, exportado: hoy, estado: e }, null, 2);
}

export function importarEstado(texto: string, cat: Catalogo): { estado: EstadoApp | null; errores: string[] } {
  let datos: unknown;
  try { datos = JSON.parse(texto); } catch { return { estado: null, errores: ['El archivo no es un JSON válido.'] }; }
  if (!esObjeto(datos) || datos.formato !== 'menu-semanal/datos' || datos.version !== 1 || !esObjeto(datos.estado)) {
    return { estado: null, errores: ['El archivo no es de datos de menu-semanal (o es de otra versión).'] };
  }
  return validarEstado(datos.estado, cat);
}
