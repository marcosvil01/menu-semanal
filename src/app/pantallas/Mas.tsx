import { useState } from 'react';
import { useApp } from '../estado/contexto';
import { Boton } from '../ui/Boton';
import { Dialogo } from '../ui/Dialogo';
import { Opcion } from '../ui/Opcion';

/** Enlace con el aspecto de un botón secundario. */
const ENLACE = 'inline-flex min-h-11 items-center rounded-full bg-superficie px-5 font-medium text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento';
const TEMAS = [['sistema', 'Sistema'], ['claro', 'Claro'], ['oscuro', 'Oscuro']] as const;

function ConfirmarBorrado({ onBorrar, onNo }: { onBorrar: () => Promise<void>; onNo: () => void }) {
  const [fallo, setFallo] = useState(false);
  return (
    <Dialogo titulo="¿Borrar todos tus datos?" onCerrar={onNo}>
      <p className="text-tenue">Se borran las personas, la semana y los precios de este navegador. No se puede deshacer.</p>
      {fallo && <p role="alert" className="text-sm text-peligro">No se han podido borrar los datos.</p>}
      <Boton onClick={() => onBorrar().catch(() => setFallo(true))}>Sí, borrar todo</Boton>
      <Boton variante="secundario" onClick={onNo}>Cancelar</Boton>
    </Dialogo>
  );
}

export function Mas({ onEditar, onBorrar }: { onEditar: () => void; onBorrar: () => Promise<void> }) {
  const { estado, cambiar } = useApp();
  const [borrando, setBorrando] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-1 border-0 p-0 min-w-0">
        <legend className="mb-1 text-lg font-medium">Tema</legend>
        {TEMAS.map(([id, texto]) => (
          <Opcion
            key={id} type="radio" name="tema" etiqueta={texto} checked={estado.ajustes.tema === id}
            onChange={() => cambiar((e) => ({ ...e, ajustes: { ...e.ajustes, tema: id } }))}
          />
        ))}
      </fieldset>
      <div className="flex flex-col items-start gap-3">
        <a href="#mas/despensa" className={ENLACE}>Despensa</a>
        <a href="#mas/precios" className={ENLACE}>Precios</a>
        <a href="#mas/datos" className={ENLACE}>Tus datos</a>
      </div>
      <div className="flex flex-col items-start gap-3">
        <Boton variante="secundario" onClick={onEditar}>Editar hogar y comidas</Boton>
        <Boton variante="secundario" onClick={() => setBorrando(true)}>Borrar todos mis datos</Boton>
      </div>
      {borrando && <ConfirmarBorrado onBorrar={onBorrar} onNo={() => setBorrando(false)} />}
    </div>
  );
}
