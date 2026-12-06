import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { Catalogo, ComparacionSuper, Resultado } from '../../core';
import type { Almacen } from '../datos/almacen';
import { cadenasDe, entradaDesdeEstado, huecosDeAjustes, lunesDe } from '../datos/entrada';
import { huellaHogar, type Clave, type EstadoApp } from '../datos/estado';
import { textoFalloMotor, type Motor } from '../motor/motor';
import { euros, FRANJA_PLURAL, sinCentimos } from '../textos';

export type Fijadas = Partial<Record<Clave, string>>;
/** `hogar`: la semana se descartó porque el hogar cambió mientras se preparaba (el aviso de «Has cambiado el hogar» ya lo dice). */
export interface FalloGenerar { texto: string; reintentar: boolean; hogar?: true }
export interface ContextoApp {
  estado: EstadoApp; cat: Catalogo; motor: Motor; hoy: string; cambiar(f: (e: EstadoApp) => EstadoApp): void;
  /** Sustituye todo el estado (copia de datos cargada) y descarta la generación en curso, que se hizo para el estado anterior. */
  reemplazar(nuevo: EstadoApp): void;
  /** Cuántas veces se ha reemplazado el estado entero: lo que se avisó antes de la última copia ya no vale. */
  copia: number;
  /** Genera la semana con `fijadas` y la guarda con `guardar` (por defecto las mismas: las del usuario). Los huecos de `fuera` (por defecto, los de la semana actual) no se planifican. Solo una generación a la vez: si ya hay una en marcha, no hace nada. */
  generar(fijadas: Fijadas, guardar?: Fijadas, fuera?: Clave[]): Promise<void>;
  /** Repite la última generación (mismas fijadas). */
  reintentar(): Promise<void>;
  generando: boolean; fallo: FalloGenerar | null;
  /** Compara los súpers de los ajustes con el estado actual. Una sola tarea del motor a la vez (generar o comparar): si ya hay una en marcha, o el estado se reemplazó mientras tanto, devuelve null. */
  comparar(): Promise<ComparacionSuper[] | null>;
  comparando: boolean;
}

const Contexto = createContext<ContextoApp | null>(null);

export function useApp(): ContextoApp {
  const c = useContext(Contexto);
  if (!c) throw new Error('useApp fuera de ProveedorApp');
  return c;
}

function mensajeFallo(r: Exclude<Resultado, { ok: true }>, presupuesto: number | null): string {
  if (r.motivo === 'presupuesto') return `Con ${sinCentimos(presupuesto ?? 0)} no llega: lo más barato que encontramos es ${euros(r.minimo)}.`;
  if (r.motivo === 'pocas_recetas') return `Solo hay ${r.disponibles} recetas posibles para ${FRANJA_PLURAL[r.franja]} con vuestras restricciones; hacen falta ${r.necesarias}.`;
  return 'No hemos podido generar la semana.'; // el detalle del núcleo es técnico: no se enseña; repetir la misma petición no lo arregla
}

/** Guarda en el almacén tras cada cambio; si guardar falla, la app sigue y avisa. */
/** `pausado` a true congela los cambios (no se aplican ni se guardan): se usa mientras se borran todos los datos para que nada los reescriba. */
export function ProveedorApp({ motor, almacen, cat, hoy, inicial, pausado, children }: { motor: Motor; almacen: Almacen; cat: Catalogo; hoy: string; inicial: EstadoApp; pausado?: RefObject<boolean>; children: ReactNode }) {
  const [estado, setEstado] = useState(inicial);
  const [falloGuardar, setFalloGuardar] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [comparando, setComparando] = useState(false);
  const [fallo, setFallo] = useState<FalloGenerar | null>(null);
  const actual = useRef(inicial); // varios cambios seguidos parten del último, no del render anterior
  const ocupado = useRef(false);
  const [copia, setCopia] = useState(0);
  const epoca = useRef(0); // sube al reemplazar el estado entero: lo que una generación en vuelo calculó ya no vale
  // Tras desmontar (p. ej. al borrar todos los datos) una generación en vuelo no debe escribir el estado antiguo en el almacén.
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  const ultima = useRef<[Fijadas, Fijadas, Clave[] | undefined]>([{}, {}, undefined]);
  const cambiar = useCallback((f: (e: EstadoApp) => EstadoApp) => {
    if (!vivo.current || pausado?.current) return;
    const nuevo = f(actual.current);
    if (huellaHogar(nuevo) !== huellaHogar(actual.current)) setFallo(null); // un fallo anterior era de otro hogar
    actual.current = nuevo;
    setEstado(nuevo);
    (async () => { await almacen.escribir(nuevo); setFalloGuardar(false); })().catch(() => setFalloGuardar(true));
  }, [almacen, pausado]);

  const reemplazar = useCallback((nuevo: EstadoApp) => {
    if (!vivo.current || pausado?.current) return;
    epoca.current++;
    setCopia(epoca.current);
    setFallo(null);
    cambiar(() => nuevo);
  }, [cambiar, pausado]);

  const generar = useCallback(async (fijadas: Fijadas, guardar: Fijadas = fijadas, fueraNuevo?: Clave[]) => {
    if (ocupado.current) return;
    ocupado.current = true;
    const mia = epoca.current;
    ultima.current = [fijadas, guardar, fueraNuevo];
    setGenerando(true);
    setFallo(null);
    try {
      const e = actual.current;
      const cadenas = cadenasDe(e.ajustes);
      // Los huecos fuera de casa solo cambian si la generación sale bien: si falla, la semana guardada sigue siendo coherente.
      const fuera = fueraNuevo ?? e.semana?.fuera ?? [];
      const entrada = { ...entradaDesdeEstado(e, cat, hoy, cadenas), huecos: huecosDeAjustes(e.ajustes, e.personas, fijadas, fuera) };
      const r = await motor.generar(entrada);
      if (!vivo.current || epoca.current !== mia) return;
      // El hogar cambió mientras se calculaba: esta semana se hizo para otras personas (o con otras alergias).
      if (huellaHogar(actual.current) !== huellaHogar(e)) { setFallo({ texto: 'Has cambiado el hogar mientras se preparaba la semana: créala de nuevo.', reintentar: true, hogar: true }); return; }
      // Se marcó la compra como hecha (o se deshizo) mientras tanto: la despensa ya se ajustó a la semana de antes.
      if (actual.current.semana?.comprada !== e.semana?.comprada) { setFallo({ texto: 'Has marcado la compra como hecha mientras se preparaba la semana: créala de nuevo.', reintentar: true }); return; }
      if (r.ok) cambiar((x) => ({ ...x, semana: { creada: hoy, lunes: lunesDe(hoy), cadenas, resultado: r, fijadas: guardar, fuera, tachados: [], comprada: false, despensaAlGenerar: { ...e.despensa } } }));
      else setFallo({ texto: mensajeFallo(r, e.ajustes.presupuesto), reintentar: false });
    } catch (err) {
      if (!vivo.current || epoca.current !== mia) return;
      setFallo({ texto: textoFalloMotor(err), reintentar: true });
    } finally {
      ocupado.current = false;
      setGenerando(false);
    }
  }, [motor, cat, hoy, cambiar]);

  const comparar = useCallback(async (): Promise<ComparacionSuper[] | null> => {
    if (ocupado.current) return null;
    ocupado.current = true;
    const mia = epoca.current;
    setComparando(true);
    try {
      const e = actual.current;
      const { cadenas: _, ...entrada } = entradaDesdeEstado(e, cat, hoy, []);
      const r = await motor.comparar(entrada, e.ajustes.cadenas, e.ajustes.modoSupers);
      return epoca.current === mia ? r : null;
    } finally {
      ocupado.current = false;
      if (vivo.current) setComparando(false);
    }
  }, [motor, cat, hoy]);

  const reintentar = useCallback(() => generar(...ultima.current), [generar]);
  const valor = useMemo(() => ({ estado, cat, motor, hoy, cambiar, reemplazar, copia, generar, reintentar, generando, fallo, comparar, comparando }), [estado, cat, motor, hoy, cambiar, reemplazar, copia, generar, reintentar, generando, fallo, comparar, comparando]);
  return (
    <Contexto value={valor}>
      {falloGuardar && <p role="alert" className="bg-superficie p-3 text-center text-sm text-aviso">No se han podido guardar los cambios en este navegador.</p>}
      {children}
    </Contexto>
  );
}
