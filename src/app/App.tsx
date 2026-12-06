import { useEffect, useState } from "react";
import type { Catalogo } from "../core";
import { almacenNavegador, type Almacen } from "./datos/almacen";
import { ESTADO_INICIAL, validarEstado, type EstadoApp } from "./datos/estado";
import { ProveedorApp, useApp } from "./estado/contexto";
import { crearMotor, type Motor } from "./motor/motor";
import { Asistente } from "./pantallas/Asistente";
import { Compra } from "./pantallas/Compra";
import { Semana } from "./pantallas/Semana";
import { Boton } from "./ui/Boton";

const DESTINOS = ["Semana", "Compra", "Más"] as const;
type Destino = (typeof DESTINOS)[number];

export interface PropsApp { motor?: Motor; almacen?: Almacen; cargarCatalogo?: () => Promise<Catalogo>; hoy?: string }

async function cargarCatalogoPorDefecto(): Promise<Catalogo> {
  const r = await fetch(import.meta.env.BASE_URL + "data/catalogo.json");
  if (!r.ok) throw new Error(`catálogo: ${r.status}`);
  return r.json();
}

type Carga = { t: "cargando" } | { t: "error" } | { t: "listo"; cat: Catalogo; estado: EstadoApp; errores: string[] };

function Contenido({ errores }: { errores: string[] }) {
  const { estado, cambiar } = useApp();
  const [destino, setDestino] = useState<Destino>("Semana");
  const [vistos, setVistos] = useState(false);
  const avisos = !vistos && errores.length > 0 && (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-2xl bg-superficie p-3 text-aviso">
      {errores.map((e) => <p key={e}>{e}</p>)}
      <Boton variante="secundario" onClick={() => setVistos(true)}>Entendido</Boton>
    </div>
  );
  if (!estado.asistenteHecho) return <>{avisos}<Asistente inicial={estado} onTerminar={(e) => cambiar(() => e)} /></>;
  return (
    <div className="min-h-dvh bg-fondo text-tinta pb-20">
      <main className="flex flex-col gap-4 p-4">
        {avisos}
        <h1 className="text-2xl font-medium">{destino}</h1>
        {destino === "Semana" && <Semana />}
        {destino === "Compra" && <Compra />}
      </main>
      <nav aria-label="Navegación principal" className="no-imprimir fixed inset-x-0 bottom-0 flex bg-superficie">
        {DESTINOS.map((d) => (
          <button
            key={d}
            type="button"
            aria-current={d === destino ? "page" : undefined}
            onClick={() => setDestino(d)}
            className="min-h-14 flex-1 text-tenue aria-[current=page]:font-medium aria-[current=page]:text-acento focus-visible:outline-2 focus-visible:outline-acento"
          >
            {d}
          </button>
        ))}
      </nav>
    </div>
  );
}

export function App(props: PropsApp) {
  // Se fijan en el primer render: cambiar de motor o de almacén a mitad de sesión no tiene sentido.
  const [motor] = useState(() => props.motor ?? crearMotor());
  const [almacen] = useState(() => props.almacen ?? almacenNavegador());
  const [hoy] = useState(() => props.hoy ?? new Date().toISOString().slice(0, 10));
  const cargarCatalogo = props.cargarCatalogo ?? cargarCatalogoPorDefecto;
  const [carga, setCarga] = useState<Carga>({ t: "cargando" });
  const [intento, setIntento] = useState(0);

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
    <ProveedorApp motor={motor} almacen={almacen} cat={carga.cat} hoy={hoy} inicial={carga.estado}>
      <Contenido errores={carga.errores} />
    </ProveedorApp>
  );
}
