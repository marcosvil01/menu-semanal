import { useState, type ChangeEvent } from 'react';
import { exportarEstado, importarEstado, type EstadoApp } from '../datos/estado';
import { MSG_ARCHIVO_ILEGIBLE } from '../datos/precios';
import { useApp } from '../estado/contexto';
import { REPO_URL } from '../textos';
import { Boton } from '../ui/Boton';
import { Titulo } from '../ui/Titulo';
import { Dialogo } from '../ui/Dialogo';

const MAX_ARCHIVO = 5 * 1024 * 1024;
const AVISOS = [
  'Los precios son orientativos y de la web de cada súper: en tienda pueden cambiar.',
  'Alérgenos: revisa siempre la etiqueta.',
  'Las dietas terapéuticas (sin gluten, embarazo…) informan, no prescriben: consulta a tu médico.',
  'Esto no es asesoría nutricional ni jurídica.',
  'Tus datos solo están en este navegador: no se envían a ningún sitio.',
];

function Copia() {
  const { estado, cat, hoy, reemplazar } = useApp();
  const [pendiente, setPendiente] = useState<{ estado: EstadoApp; errores: string[] } | null>(null);
  const [fallos, setFallos] = useState<string[]>([]); // el archivo no se ha podido usar: no se ha tocado nada
  const [cargada, setCargada] = useState<string[] | null>(null); // avisos no fatales de la última copia cargada

  const descargar = () => {
    const url = URL.createObjectURL(new Blob([exportarEstado(estado, hoy)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `menu-semanal-${hoy}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0); // Safari necesita que la descarga empiece antes de soltar la URL
  };

  const cargar = async (ev: ChangeEvent<HTMLInputElement>) => {
    const entrada = ev.currentTarget;
    const archivo = entrada.files?.[0];
    if (!archivo) return;
    setFallos([]);
    setCargada(null);
    try {
      if (archivo.size > MAX_ARCHIVO) { setFallos(['El archivo es demasiado grande.']); return; }
      const texto = await archivo.text().catch(() => null);
      if (texto === null) { setFallos([MSG_ARCHIVO_ILEGIBLE]); return; }
      const r = importarEstado(texto, cat);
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
    reemplazar(pendiente.estado);
    setCargada(pendiente.errores);
    setPendiente(null);
  };

  return (
    <section aria-labelledby="datos-copia" className="flex flex-col items-start gap-3">
      <h2 id="datos-copia" className="text-lg font-medium">Copia de tus datos</h2>
      <p className="text-tenue">Guarda un archivo con tus personas, tu semana, tu despensa y tus precios, o recupéralo aquí.</p>
      <div className="flex flex-wrap gap-2">
        <Boton variante="secundario" onClick={descargar}>Descargar copia</Boton>
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-superficie px-5 font-medium text-tinta focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-acento">
          Cargar copia
          <input type="file" accept="application/json,.json" onChange={cargar} className="sr-only" />
        </label>
      </div>
      <div role="status" className="flex flex-col gap-1">
        {cargada && (
          <>
            <p>Copia cargada.</p>
            {cargada.length > 0 && <ul className="flex flex-col gap-1 text-sm text-aviso">{cargada.map((e) => <li key={e}>{e}</li>)}</ul>}
          </>
        )}
      </div>
      {fallos.length > 0 && <ul role="alert" className="flex flex-col gap-1 text-sm text-peligro">{fallos.map((e) => <li key={e}>{e}</li>)}</ul>}
      {pendiente && (
        <Dialogo titulo="¿Cargar esta copia?" onCerrar={() => setPendiente(null)}>
          <p className="text-tenue">Esto sustituye todo lo que tienes en este navegador.</p>
          {pendiente.errores.length > 0 && <ul className="flex flex-col gap-1 text-sm text-aviso">{pendiente.errores.map((e) => <li key={e}>{e}</li>)}</ul>}
          <Boton onClick={confirmar}>Cargar copia</Boton>
          <Boton variante="secundario" onClick={() => setPendiente(null)}>Cancelar</Boton>
        </Dialogo>
      )}
    </section>
  );
}

export function Datos({ onVolver }: { onVolver: () => void }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-2">
        <Boton variante="secundario" onClick={onVolver}>Volver</Boton>
        <Titulo>Tus datos</Titulo>
      </div>
      <Copia />
      <section aria-labelledby="datos-avisos" className="flex flex-col gap-2">
        <h2 id="datos-avisos" className="text-lg font-medium">Avisos</h2>
        <ul className="flex flex-col gap-2 text-tenue">{AVISOS.map((a) => <li key={a}>{a}</li>)}</ul>
      </section>
      <section aria-labelledby="datos-creditos" className="flex flex-col items-start gap-2">
        <h2 id="datos-creditos" className="text-lg font-medium">Créditos</h2>
        <p className="text-tenue">Código con licencia MIT.</p>
        <p className="text-tenue">Recetas propias con licencia CC BY 4.0.</p>
        <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-acento underline">Código en GitHub</a>
      </section>
    </div>
  );
}
