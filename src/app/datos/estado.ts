import {
  ALERGENOS, leerPreciosPersonales, REGLAS_DIETA, validarPlan,
  type Cadena, type Catalogo, type Compra, type ComidaPlan, type Franja, type Oferta, type Persona, type PrecioLector, type PrecioUsuario, type Resultado,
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
  /** Huecos que se comen fuera de casa: no se planifican. */
  fuera: Clave[];
  /** La despensa con la que se generó la semana (una copia): «Aprovecha de tu despensa» habla de esa, no de la de hoy. Ausente en las semanas de antes. */
  despensaAlGenerar?: Record<string, number>;
}
export interface EstadoApp {
  version: 1; personas: Persona[]; ajustes: Ajustes; semana: SemanaGuardada | null; despensa: Record<string, number>;
  /** Ingredientes de la despensa (cantidad > 0) que conviene gastar antes. */
  caducaPronto: string[];
  preciosUsuario: PrecioUsuario[]; preciosPersonales: PrecioLector[]; asistenteHecho: boolean;
}

export const CADENAS: readonly Cadena[] = ['carrefour', 'aldi', 'alcampo', 'mercadona', 'dia', 'lidl', 'eroski'];
const FRANJAS: readonly Franja[] = ['desayuno', 'comida', 'cena'];
const TEMAS = ['sistema', 'claro', 'oscuro'] as const;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const CLAVE = /^[0-6]-(desayuno|comida|cena)$/;
export const MSG_ILEGIBLE = 'No se han podido leer tus datos guardados; empezamos de cero.';
const MSG_SEMANA = 'Se ha descartado la semana guardada; puedes crearla de nuevo.';

export const ESTADO_INICIAL: EstadoApp = {
  version: 1, personas: [],
  ajustes: {
    presupuesto: null, cadenas: ['aldi'], modoSupers: 'uno',
    comidas: { desayuno: Array(7).fill(false), comida: Array(7).fill(true), cena: Array(7).fill(true) },
    tiempoEntreSemana: 30, tiempoFinde: 60, codigoPostal: '', tema: 'sistema',
  },
  semana: null, despensa: {}, caducaPronto: [], preciosUsuario: [], preciosPersonales: [], asistenteHecho: false,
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
function motivoPersona(p: unknown): string | null {
  if (!esObjeto(p)) return 'no es una persona';
  if (!Number.isInteger(p.edad) || (p.edad as number) < 1 || (p.edad as number) > 120) return 'la edad debe ser un número entero de 1 a 120';
  if (!esNum(p.racion) || p.racion < 0.3 || p.racion > 2) return 'la ración debe estar entre 0,3 y 2';
  if (!esLista(p.alergias, esAlergeno)) return 'tiene una alergia que no existe';
  if (!esLista(p.evitar, esAlergeno)) return 'tiene un alérgeno a evitar que no existe';
  if (!esLista(p.dietas, esDieta)) return 'tiene una dieta que no existe';
  return null;
}

function leerPersonas(x: unknown, ingredientes: Set<string>, errores: string[], descartadas: string[]): Persona[] {
  const personas: Persona[] = [];
  const ids = new Set<string>();
  for (const p of Array.isArray(x) ? x : []) {
    const quien = esObjeto(p) && esTexto(p.nombre) ? p.nombre : 'una persona';
    const motivo = !esObjeto(p) ? 'no es una persona'
      : !esTexto(p.id) ? 'le falta el identificador'
        : !esTexto(p.nombre) ? 'le falta el nombre'
          : ids.has(p.id) ? 'su identificador está repetido'
            : motivoPersona(p);
    if (motivo !== null) { const m = `Se ha descartado a ${quien}: ${motivo}.`; errores.push(m); descartadas.push(m); continue; }
    const o = p as unknown as Persona;
    ids.add(o.id);
    // Ni un ingrediente que ya no está en el catálogo ni un valor que no es un texto invalidan a la persona: se quitan de lo que no le gusta y se avisa.
    const crudo: unknown = (o as { noMeGusta?: unknown }).noMeGusta;
    const lista: unknown[] = Array.isArray(crudo) ? crudo : [];
    if (!Array.isArray(crudo)) errores.push(`Lo que no le gusta a ${o.nombre} no era una lista de ingredientes: se ha vaciado.`);
    const noMeGusta = lista.filter((i): i is string => typeof i === 'string' && ingredientes.has(i));
    const quitados = lista.length - noMeGusta.length;
    if (quitados > 0) errores.push(quitados === 1 ? `Se ha quitado de lo que no le gusta a ${o.nombre} 1 ingrediente que ya no existe.` : `Se han quitado de lo que no le gusta a ${o.nombre} ${quitados} ingredientes que ya no existen.`);
    personas.push({ id: o.id, nombre: o.nombre, edad: o.edad, racion: o.racion, alergias: [...o.alergias], evitar: [...o.evitar], dietas: [...o.dietas], noMeGusta });
  }
  return personas;
}

/** Ingredientes del catálogo con cantidad de 0 o más; undefined si no es un objeto. */
function leerDespensa(x: unknown, ingredientes: Set<string>): Record<string, number> | undefined {
  if (!esObjeto(x)) return undefined;
  const despensa: Record<string, number> = {};
  for (const [id, n] of Object.entries(x)) if (ingredientes.has(id) && esNum(n) && n >= 0) despensa[id] = n;
  return despensa;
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

const esNum0 = (x: unknown): x is number => esNum(x) && x >= 0;
const esDia = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 6;
const FUENTES: readonly Oferta['fuente'][] = ['usuario', 'lector', 'estimado', 'orientativo'];
const esFuente = enLista(FUENTES);
// El viaje de ida y vuelta por ISO descarta fechas imposibles que Date.parse acepta (2026-02-30).
const lunesReal = (s: unknown): s is string => {
  if (typeof s !== 'string' || !FECHA.test(s)) return false;
  const t = Date.parse(s);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s && new Date(t).getUTCDay() === 1;
};
const cadenasSemana = (x: unknown): x is Cadena[] => Array.isArray(x) && x.length >= 1 && x.length <= 2 && x.every(esCadena) && new Set(x).size === x.length;

// Los leer* reconstruyen campo a campo (nada de `as`): no sobreviven claves extra ni __proto__. null = no vale.
function leerComida(c: unknown): ComidaPlan | null {
  if (!esObjeto(c) || !esDia(c.dia) || !esFranja(c.franja) || typeof c.receta !== 'string' || !Array.isArray(c.comensales)) return null;
  const comensales: ComidaPlan['comensales'] = [];
  for (const m of c.comensales) {
    if (!esObjeto(m) || typeof m.persona !== 'string' || typeof m.variante !== 'string' || !esNum(m.racion)) return null;
    comensales.push({ persona: m.persona, variante: m.variante, racion: m.racion });
  }
  const comida: ComidaPlan = { dia: c.dia, franja: c.franja, receta: c.receta, comensales };
  if (c.sobrasDe !== undefined) {
    if (!esObjeto(c.sobrasDe) || !esDia(c.sobrasDe.dia) || !esFranja(c.sobrasDe.franja)) return null;
    comida.sobrasDe = { dia: c.sobrasDe.dia, franja: c.sobrasDe.franja };
  }
  return comida;
}

function leerOferta(o: unknown): Oferta | null {
  if (!esObjeto(o) || typeof o.producto !== 'string' || !esCadena(o.cadena) || !esNum0(o.cantidad) || !esNum0(o.euros)
    || !esFuente(o.fuente) || typeof o.fecha !== 'string' || typeof o.antiguo !== 'boolean') return null;
  return { producto: o.producto, cadena: o.cadena, cantidad: o.cantidad, euros: o.euros, fuente: o.fuente, fecha: o.fecha, antiguo: o.antiguo };
}

function leerCompra(c: unknown, ingredientes: Set<string>): Compra | null {
  if (!esObjeto(c) || typeof c.ingrediente !== 'string' || !ingredientes.has(c.ingrediente) || !esNum0(c.necesidad) || !esNum0(c.sobrante)
    || typeof c.sinPrecio !== 'boolean' || !(c.euros === null || esNum0(c.euros)) || !Array.isArray(c.envases)) return null;
  const envases: Compra['envases'] = [];
  for (const e of c.envases) {
    const oferta = esObjeto(e) ? leerOferta(e.oferta) : null;
    if (!oferta || !esObjeto(e) || !esNum0(e.unidades)) return null;
    envases.push({ oferta, unidades: e.unidades });
  }
  return { ingrediente: c.ingrediente, necesidad: c.necesidad, envases, euros: c.euros, sobrante: c.sobrante, sinPrecio: c.sinPrecio };
}

/** Todos los elementos válidos, o null si alguno no lo es. */
function todos<T>(x: unknown, leer: (v: unknown) => T | null): T[] | null {
  if (!Array.isArray(x)) return null;
  const fuera: T[] = [];
  for (const v of x) { const r = leer(v); if (r === null) return null; fuera.push(r); }
  return fuera;
}

const leerFuera = (x: unknown): Clave[] =>
  Array.isArray(x) && x.every((k) => typeof k === 'string' && CLAVE.test(k)) && new Set(x).size === x.length ? [...x as Clave[]] : [];

/** La semana guardada, o null si falta algo, no es de esta forma o ya no es válida con las personas y el catálogo actuales. */
function leerSemana(x: unknown, personas: Persona[], cat: Catalogo): SemanaGuardada | null {
  if (!esObjeto(x) || !esObjeto(x.resultado) || !esObjeto(x.fijadas)) return null;
  const r = x.resultado;
  const ingredientes = new Set(cat.ingredientes.map((i) => i.id));
  const comidas = todos(r.comidas, leerComida);
  const compra = todos(r.compra, (c) => leerCompra(c, ingredientes));
  if (typeof x.creada !== 'string' || !FECHA.test(x.creada) || !lunesReal(x.lunes) || !cadenasSemana(x.cadenas)
    || !esLista(x.tachados, (t) => typeof t === 'string') || typeof x.comprada !== 'boolean') return null;
  if (r.ok !== true || !comidas || !compra || !esNum0(r.euros) || typeof r.costeIncompleto !== 'boolean'
    || !esLista(r.avisos, (a) => typeof a === 'string')) return null;

  const recetas = new Set(cat.recetas.map((rc) => rc.id));
  const fijadas: Partial<Record<Clave, string>> = {};
  for (const [k, v] of Object.entries(x.fijadas)) {
    if (!CLAVE.test(k) || typeof v !== 'string' || !recetas.has(v)) return null;
    fijadas[k as Clave] = v;
  }
  // `fuera` ausente o inválido (clave desconocida o repetida) vale como vacío, sin error.
  const fuera = leerFuera(x.fuera);
  const despensaAlGenerar = leerDespensa(x.despensaAlGenerar, ingredientes); // ausente o inválida: sin definir, sin error
  if (comidas.some((c) => fuera.includes(`${c.dia}-${c.franja}` as Clave))) return null; // un hueco fuera de casa no puede tener comida
  // Una persona añadida después de generar no puede comer una semana que nadie validó para ella.
  if (personas.some((p) => comidas.some((c) => !c.comensales.some((m) => m.persona === p.id)))) return null;
  try {
    if (validarPlan(comidas, personas, cat).length > 0) return null;
  } catch { return null; } // validarPlan no lanza, pero esto es la frontera de confianza
  return {
    creada: x.creada, lunes: x.lunes, cadenas: [...x.cadenas], fijadas, fuera, tachados: [...(x.tachados as string[])], comprada: x.comprada,
    ...(despensaAlGenerar ? { despensaAlGenerar } : {}),
    resultado: { ok: true, comidas, compra, euros: r.euros, costeIncompleto: r.costeIncompleto, avisos: [...(r.avisos as string[])] },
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

function validar(datos: unknown, cat: Catalogo): { estado: EstadoApp; errores: string[]; descartadas: string[] } {
  if (!esObjeto(datos) || datos.version !== 1) return { estado: structuredClone(ESTADO_INICIAL), errores: [MSG_ILEGIBLE], descartadas: [] };
  const errores: string[] = [];
  const descartadas: string[] = [];
  const ingredientes = new Set(cat.ingredientes.map((i) => i.id));
  const personas = leerPersonas(datos.personas, ingredientes, errores, descartadas);
  const ajustes = leerAjustes(datos.ajustes, errores);

  let semana: SemanaGuardada | null = null;
  if (datos.semana !== null && datos.semana !== undefined) {
    semana = leerSemana(datos.semana, personas, cat);
    if (!semana) errores.push(MSG_SEMANA);
  }
  const despensa = leerDespensa(datos.despensa, ingredientes) ?? {};
  // Solo ids del catálogo, sin repetir y que sigan en la despensa con algo; si no, vacío sin error.
  const caducaPronto = Array.isArray(datos.caducaPronto) ? [...new Set(datos.caducaPronto.filter((id): id is string => typeof id === 'string' && Object.hasOwn(despensa, id) && despensa[id]! > 0))] : [];
  const precios = leerPreciosPersonales({ formato: 'menu-semanal/precios', version: 1, generado: '', precios: datos.preciosPersonales ?? [] }, cat);
  errores.push(...precios.errores.map((e) => `Precios personales: ${e}`));

  return {
    estado: {
      version: 1, personas, ajustes, semana, despensa, caducaPronto, preciosUsuario: leerPreciosUsuario(datos.preciosUsuario, ingredientes, errores),
      preciosPersonales: precios.precios, asistenteHecho: datos.asistenteHecho === true && personas.length > 0,
    },
    errores, descartadas,
  };
}

/** Frontera de confianza: lo que viene de IndexedDB o de un archivo puede estar corrupto o manipulado. Nunca lanza. */
export function validarEstado(datos: unknown, cat: Catalogo): { estado: EstadoApp; errores: string[] } {
  const { estado, errores } = validar(datos, cat);
  return { estado, errores };
}

/** Cualquier cambio en una persona invalida la semana hecha (las reglas de edad y ración del núcleo afectan a la seguridad). */
export const huellaHogar = (e: EstadoApp) => JSON.stringify(e.personas.map((p) => [p.id, p.nombre, p.edad, p.racion, [...p.alergias].sort(), [...p.evitar].sort(), [...p.dietas].sort(), [...p.noMeGusta].sort()]));

export function exportarEstado(e: EstadoApp, hoy: string): string {
  return JSON.stringify({ formato: 'menu-semanal/datos', version: 1, exportado: hoy, estado: e }, null, 2);
}

/** `descartadas`: el motivo de cada persona que no se ha podido leer (también está en `errores`). */
export function importarEstado(texto: string, cat: Catalogo): { estado: EstadoApp | null; errores: string[]; descartadas: string[] } {
  let datos: unknown;
  try { datos = JSON.parse(texto); } catch { return { estado: null, errores: ['El archivo no es un JSON válido.'], descartadas: [] }; }
  if (!esObjeto(datos) || datos.formato !== 'menu-semanal/datos' || datos.version !== 1 || !esObjeto(datos.estado)) {
    return { estado: null, errores: ['El archivo no es de datos de menu-semanal (o es de otra versión).'], descartadas: [] };
  }
  const r = validar(datos.estado, cat);
  // Si lo de dentro es ilegible, validar devuelve el estado inicial: la UI no debe pisar los datos del usuario con él.
  return r.errores[0] === MSG_ILEGIBLE ? { estado: null, errores: r.errores, descartadas: [] } : r;
}
