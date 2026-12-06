import { useState } from 'react';
import { exportarEstado } from '../datos/estado';
import { useApp } from '../estado/contexto';
import { REPO_URL } from '../textos';
import { Boton } from '../ui/Boton';
import { Titulo } from '../ui/Titulo';
import { CargarCopia } from '../ui/CargarCopia';

const AVISOS = [
  'Los precios son orientativos y de la web de cada súper: en tienda pueden cambiar.',
  'Alérgenos: revisa siempre la etiqueta.',
  'Las dietas terapéuticas (sin gluten, embarazo…) informan, no prescriben: consulta a tu médico.',
  'Esto no es asesoría nutricional ni jurídica.',
  'Tus datos solo están en este navegador: no se envían a ningún sitio.',
];

function Copia() {
  const { estado, cat, hoy, reemplazar } = useApp();
  const [cargada, setCargada] = useState<string[] | null>(null); // avisos no fatales de la última copia cargada

  const descargar = () => {
    const url = URL.createObjectURL(new Blob([exportarEstado(estado, hoy)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `menu-semanal-${hoy}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0); // Safari necesita que la descarga empiece antes de soltar la URL
  };

  return (
    <section aria-labelledby="datos-copia" className="flex flex-col items-start gap-3">
      <h2 id="datos-copia" className="text-lg font-medium">Copia de tus datos</h2>
      <p className="text-tenue">Guarda un archivo con tus personas, tu semana, tu despensa y tus precios, o recupéralo aquí.</p>
      <div className="flex flex-wrap gap-2">
        <Boton variante="secundario" onClick={descargar}>Descargar copia</Boton>
        <CargarCopia cat={cat} texto="Cargar copia" onCargar={(nuevo, errores) => { reemplazar(nuevo); setCargada(errores); }} onElegir={() => setCargada(null)} />
      </div>
      <div role="status" className="flex flex-col gap-1">
        {cargada && (
          <>
            <p>Copia cargada.</p>
            {cargada.length > 0 && <ul className="flex flex-col gap-1 text-sm text-aviso">{cargada.map((e) => <li key={e}>{e}</li>)}</ul>}
          </>
        )}
      </div>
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
