import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Catalogo } from "../core";
import { almacenNavegador, type Almacen } from "./datos/almacen";
import { ESTADO_INICIAL, huellaHogar, MSG_ILEGIBLE, validarEstado, type EstadoApp } from "./datos/estado";
import { ProveedorApp, useApp } from "./estado/contexto";
import { crearMotor, type Motor } from "./motor/motor";
import { Asistente } from "./pantallas/Asistente";
import { Compra } from "./pantallas/Compra";
import { Datos } from "./pantallas/Datos";
import { Despensa } from "./pantallas/Despensa";
import { Precios } from "./pantallas/Precios";
import { Semana } from "./pantallas/Semana";
import { Mas } from "./pantallas/Mas";
import { Receta } from "./pantallas/Receta";
import { hayVersionNueva, recargarConVersionNueva, suscribirVersionNueva } from "./sw-registro";
import { aplicarTema, olvidarTema } from "./tema";
import { Boton } from "./ui/Boton";

const DESTINOS = ["Semana", "Compra", "Más"] as const;
type Destino = (typeof DESTINOS)[number];
const HASH: Record<Destino, string> = { Semana: "semana", Compra: "compra", "Más": "mas" };
const PREFIJO_RECETA = "#receta/";
const PREFIJO_MAS = "#mas/";
const SUBRUTAS = { "#mas/despensa": "despensa", "#mas/precios": "precios", "#mas/datos": "datos" } as const;
type Sub = (typeof SUBRUTAS)[keyof typeof SUBRUTAS] | null;
/** `#receta/<día>-<franja>` cuelga de Semana y `#mas/despensa`, `#mas/precios` y `#mas/datos` de Más: allí se marca la navegación. */
const rutaDeHash = (): { destino: Destino; receta: string | null; sub: Sub } => {
  if (location.hash.startsWith(PREFIJO_RECETA)) return { destino: "Semana", receta: location.hash.slice(PREFIJO_RECETA.length), sub: null };
  const sub = (SUBRUTAS as Record<string, Sub>)[location.hash];
  if (sub) return { destino: "Más", receta: null, sub };
  return { destino: DESTINOS.find((d) => "#" + HASH[d] === location.hash) ?? "Semana", receta: null, sub: null };
};

/** Hoy en hora local, yyyy-mm-dd (con toISOString, de madrugada saldría el día anterior en España). */
const hoyLocal = () => new Date().toLocaleDateString('sv-SE');

export interface PropsApp { motor?: Motor; almacen?: Almacen; cargarCatalogo?: () => Promise<Catalogo>; hoy?: string }

async function cargarCatalogoPorDefecto(): Promise<Catalogo> {
  const r = await fetch(import.meta.env.BASE_URL + "data/catalogo.json");
  if (!r.ok) throw new Error(`catálogo: ${r.status}`);
  return r.json();
}

type Carga = { t: "cargando" } | { t: "error" } | { t: "listo"; cat: Catalogo; estado: EstadoApp; errores: string[] };

/**
 * Franja fija «Hay una versión nueva. Recargar». El contenedor `role="status"` está siempre montado y se llena solo cuando hay versión nueva,
 * para que los lectores de pantalla lo anuncien. Con navegación va por encima de ella (min-h-14 más la zona segura). No interrumpe nada:
 * si no se pulsa, la app sigue con la versión vieja.
 */
function FranjaVersion({ hay, sobreNav = false }: { hay: boolean; sobreNav?: boolean }) {
  const posicion = sobreNav ? "bottom-[calc(3.5rem+env(safe-area-inset-bottom))]" : "bottom-[env(safe-area-inset-bottom)]";
  return (
    <div role="status" className={hay ? `no-imprimir fixed inset-x-0 ${posicion} bg-acento text-acento-tinta pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]` : undefined}>
      {hay && (
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4 py-2">
          <p>Hay una versión nueva.</p>
          <Boton variante="secundario" onClick={recargarConVersionNueva}>Recargar</Boton>
        </div>
      )}
    </div>
  );
}

function Contenido({ errores, onBorrar, trasBorrar }: { errores: string[]; onBorrar: () => Promise<void>; trasBorrar: boolean }) {
  const { estado, cat, cambiar, copia, fallo, reemplazar } = useApp();
  const [{ destino, receta, sub }, setRuta] = useState(rutaDeHash);
  const [editando, setEditando] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  const origen = useRef<string | null>(null); // enlace (href) de la pantalla de la que se viene: la receta o la subpantalla de Más abierta
  const [hogarEn, setHogarEn] = useState<number | null>(null); // `copia` en la que se cambió el hogar: al cargar una copia, el aviso ya no vale
  // Un solo aviso: si la generación descartada ya lo dice (fallo del hogar), este sobra; otro fallo no lo tapa.
  const hogarCambiado = hogarEn === copia && !estado.semana && !fallo?.hogar;
  const tema = estado.ajustes.tema;
  const versionNueva = useSyncExternalStore(suscribirVersionNueva, hayVersionNueva);
  useEffect(() => { aplicarTema(tema); }, [tema]);
  useEffect(() => {
    const alCambiar = () => setRuta(rutaDeHash());
    window.addEventListener("hashchange", alCambiar);
    return () => window.removeEventListener("hashchange", alCambiar);
  }, []);
  // Al volver de una receta a Semana, o de una subpantalla a Más, el foco va al enlace de la pantalla de la que se viene; si ya no está, al título. Si se va a otra pestaña, se queda donde está.
  useEffect(() => {
    const abierta = receta !== null ? PREFIJO_RECETA + receta : sub ? PREFIJO_MAS + sub : null;
    if (abierta !== null) { origen.current = abierta; return; }
    const href = origen.current;
    origen.current = null;
    if (href === null || destino !== (href.startsWith(PREFIJO_RECETA) ? "Semana" : "Más")) return;
    const enlace = [...document.querySelectorAll<HTMLElement>("a[href]")].find((a) => a.getAttribute("href") === href);
    (enlace ?? titulo.current)?.focus();
  }, [receta, destino, sub]);
  const ir = (d: Destino) => { setRuta({ destino: d, receta: null, sub: null }); location.hash = HASH[d]; };
  const [vistos, setVistos] = useState(false);
  // Se aceptan una vez: el estado ya validado se guarda y los avisos no vuelven. Si no se pudo leer nada, no se pisa lo guardado con un estado vacío.
  const entendido = () => { setVistos(true); if (!errores.includes(MSG_ILEGIBLE)) cambiar((x) => x); };
  const avisos = !vistos && errores.length > 0 && (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-2xl bg-superficie p-3 text-aviso">
      {errores.map((e) => <p key={e}>{e}</p>)}
      <Boton variante="secundario" onClick={entendido}>Entendido</Boton>
    </div>
  );
  if (!estado.asistenteHecho || editando) {
    const terminar = (e: EstadoApp) => {
      const cambio = editando && huellaHogar(e) !== huellaHogar(estado);
      setEditando(false);
      setHogarEn(cambio ? copia : null);
      if (!editando) ir("Semana"); // la primera vez se entra siempre por Semana, aunque la URL traiga otro hash
      // Se fusiona sobre el estado vigente, no sobre la instantánea con la que se abrió el asistente.
      cambiar((x) => ({ ...x, personas: e.personas, ajustes: e.ajustes, asistenteHecho: true, semana: cambio ? null : x.semana }));
    };
    return (
      <>
        {avisos}
        <Asistente inicial={estado} onTerminar={terminar} onCancelar={editando ? () => setEditando(false) : undefined} enfocarAlMontar={editando || trasBorrar}
          // Solo la primera vez: al editar el hogar ya se llega a «Tus datos» desde Más.
          copia={editando ? undefined : { cat, onCargar: (e) => { reemplazar(e); ir("Semana"); } }} />
        {versionNueva && <div aria-hidden className="h-20" />}
        <FranjaVersion hay={versionNueva} />
      </>
    );
  }
  return (
    <div className={`min-h-dvh bg-fondo text-tinta pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] ${versionNueva ? "pb-[calc(9rem+env(safe-area-inset-bottom))]" : "pb-[calc(5rem+env(safe-area-inset-bottom))]"}`}>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
        {avisos}
        <p role="status" className={hogarCambiado ? "rounded-2xl bg-superficie p-3 text-aviso" : undefined}>{hogarCambiado ? "Has cambiado el hogar: crea la semana de nuevo." : ""}</p>
        {receta === null && !sub && <h1 ref={titulo} tabIndex={-1} className="text-2xl font-medium outline-none">{destino}</h1>}
        {receta !== null && <Receta key={receta} clave={receta} onVolver={() => ir("Semana")} />}
        {receta === null && destino === "Semana" && <Semana />}
        {receta === null && destino === "Compra" && <Compra />}
        {sub === "despensa" && <Despensa onVolver={() => ir("Más")} />}
        {sub === "precios" && <Precios onVolver={() => ir("Más")} />}
        {sub === "datos" && <Datos onVolver={() => ir("Más")} />}
        {receta === null && !sub && destino === "Más" && <Mas onEditar={() => setEditando(true)} onBorrar={onBorrar} />}
      </main>
      <FranjaVersion hay={versionNueva} sobreNav />
      <nav aria-label="Navegación principal" className="no-imprimir fixed inset-x-0 bottom-0 bg-superficie pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]">
        <div className="mx-auto flex w-full max-w-2xl">
          {DESTINOS.map((d) => (
            <button
              key={d}
              type="button"
              aria-current={d === destino ? "page" : undefined}
              onClick={() => ir(d)}
              className="min-h-14 flex-1 text-tenue aria-[current=page]:font-medium aria-[current=page]:text-acento focus-visible:outline-2 focus-visible:outline-acento"
            >
              {d}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

export function App(props: PropsApp) {
  // Se fijan en el primer render: cambiar de motor o de almacén a mitad de sesión no tiene sentido.
  const [motor] = useState(() => props.motor ?? crearMotor());
  const [almacen] = useState(() => props.almacen ?? almacenNavegador());
  // Con la pestaña abierta de un día para otro, `hoy` se recalcula al volver a verla; si llega por props (tests) manda esa y no se recalcula.
  const [hoyAuto, setHoyAuto] = useState(hoyLocal);
  useEffect(() => {
    if (props.hoy !== undefined) return;
    const alVolver = () => { if (document.visibilityState === 'visible') setHoyAuto(hoyLocal()); };
    document.addEventListener('visibilitychange', alVolver);
    return () => document.removeEventListener('visibilitychange', alVolver);
  }, [props.hoy]);
  const hoy = props.hoy ?? hoyAuto;
  const cargarCatalogo = props.cargarCatalogo ?? cargarCatalogoPorDefecto;
  const [carga, setCarga] = useState<Carga>({ t: "cargando" });
  const [intento, setIntento] = useState(0);
  const [vez, setVez] = useState(0); // cambia al borrar los datos para empezar de cero
  const pausado = useRef(false); // mientras se borra, el proveedor no escribe: una generación que acabe a medias no puede deshacer el borrado
  useEffect(() => { pausado.current = false; }, [vez]); // el proveedor nuevo ya está montado

  useEffect(() => {
    let vivo = true;
    setCarga({ t: "cargando" });
    (async () => {
      const cat = await cargarCatalogo();
      const datos = await almacen.leer().catch(() => null); // sin almacén (modo privado, etc.) se empieza de cero con aviso
      // undefined = primera vez: no hay nada que avisar.
      const { estado, errores } = datos === undefined ? { estado: structuredClone(ESTADO_INICIAL), errores: [] } : validarEstado(datos, cat);
      if (vivo) setCarga({ t: "listo", cat, estado, errores });
    })().catch(() => { if (vivo) setCarga({ t: "error" }); });
    return () => { vivo = false; };
  }, [intento]);

  async function borrar() {
    pausado.current = true;
    try { await almacen.borrar(); } catch (e) { pausado.current = false; throw e; }
    olvidarTema(); // el espejo del tema (public/tema.js) también es un dato del usuario
    location.hash = HASH.Semana;
    setCarga((c) => (c.t === "listo" ? { ...c, estado: structuredClone(ESTADO_INICIAL), errores: [] } : c));
    setVez((n) => n + 1);
  }

  if (carga.t === "cargando") return <p className="p-4 text-tenue">Cargando…</p>;
  if (carga.t === "error") {
    return (
      <div className="flex flex-col items-start gap-3 p-4">
        <p role="alert">No se ha podido cargar el catálogo.</p>
        <Boton onClick={() => setIntento((n) => n + 1)}>Reintentar</Boton>
      </div>
    );
  }
  return (
    <ProveedorApp key={vez} pausado={pausado} motor={motor} almacen={almacen} cat={carga.cat} hoy={hoy} inicial={carga.estado}>
      <Contenido errores={carga.errores} onBorrar={borrar} trasBorrar={vez > 0} />
    </ProveedorApp>
  );
}
