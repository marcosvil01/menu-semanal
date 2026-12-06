import { useState, type ChangeEvent } from 'react';
import type { Catalogo } from '../../core';
import { importarEstado, type EstadoApp } from '../datos/estado';
import { leerArchivo, MAX_ARCHIVO } from '../datos/archivo';
import { Boton } from './Boton';
import { Dialogo } from './Dialogo';

/**
 * Elegir un archivo de copia de datos, validarlo (`importarEstado`) y, tras confirmar en el diálogo, entregarlo con `onCargar`.
 * Lo usan Datos («Cargar copia») y el asistente («Ya tengo una copia»). `errores` son los avisos no fatales de la copia.
 * `onElegir` avisa de que se ha elegido un archivo (antes de validarlo).
 */
export function CargarCopia({ cat, texto, onCargar, onElegir }: { cat: Catalogo; texto: string; onCargar: (estado: EstadoApp, errores: string[]) => void; onElegir?: () => void }) {
  const [pendiente, setPendiente] = useState<{ estado: EstadoApp; errores: string[] } | null>(null);
  const [fallos, setFallos] = useState<string[]>([]); // el archivo no se ha podido usar: no se ha tocado nada

  const cargar = async (ev: ChangeEvent<HTMLInputElement>) => {
    const entrada = ev.currentTarget;
    const archivo = entrada.files?.[0];
    if (!archivo) return;
    setFallos([]);
    onElegir?.(); // lo que el padre mostrara de la copia anterior ya no vale
    try {
      const leido = await leerArchivo(archivo, MAX_ARCHIVO);
      if ('error' in leido) { setFallos([leido.error]); return; }
      const r = importarEstado(leido.texto, cat);
      if (r.estado === null) setFallos(r.errores);
      // Una persona perdida cambiaría en silencio a quién se cocina (y qué alergias se respetan): mejor no cargar nada.
      else if (r.descartadas.length > 0) setFallos(['Esta copia tiene personas que no se pueden leer: no se carga.', ...r.descartadas]);
      else if (r.estado.personas.length === 0 || !r.estado.asistenteHecho) setFallos(['Esta copia no tiene personas: no se carga.', ...r.errores]); // dejaría la app en el asistente y borraría lo que hay
      else setPendiente({ estado: r.estado, errores: r.errores });
    } finally {
      entrada.value = ''; // permite elegir el mismo archivo otra vez
    }
  };

  const confirmar = () => {
    if (!pendiente) return;
    const { estado, errores } = pendiente;
    setPendiente(null);
    onCargar(estado, errores);
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-superficie px-5 font-medium text-tinta focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-acento">
        {texto}
        <input type="file" accept="application/json,.json" onChange={cargar} className="sr-only" />
      </label>
      {fallos.length > 0 && <ul role="alert" className="flex flex-col gap-1 text-sm text-peligro">{fallos.map((e) => <li key={e}>{e}</li>)}</ul>}
      {pendiente && (
        <Dialogo titulo="¿Cargar esta copia?" onCerrar={() => setPendiente(null)}>
          <p className="text-tenue">Esto sustituye todo lo que tienes en este navegador.</p>
          {pendiente.errores.length > 0 && <ul className="flex flex-col gap-1 text-sm text-aviso">{pendiente.errores.map((e) => <li key={e}>{e}</li>)}</ul>}
          <Boton onClick={confirmar}>Cargar copia</Boton>
          <Boton variante="secundario" onClick={() => setPendiente(null)}>Cancelar</Boton>
        </Dialogo>
      )}
    </div>
  );
}
