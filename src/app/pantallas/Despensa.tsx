import { useState, type FormEvent } from 'react';
import type { Ingrediente } from '../../core';
import { darBasicoPorTenido, leerCantidad, marcarCaduca, ponerCantidad, quitarDeDespensa, seccionesDespensa, type FilaDespensa } from '../datos/despensa';
import { mayuscula } from '../datos/lista';
import { useApp } from '../estado/contexto';
import { Boton } from '../ui/Boton';
import { Campo } from '../ui/Campo';
import { Interruptor } from '../ui/Interruptor';
import { Opcion } from '../ui/Opcion';

const texto = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
const normal = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();

function Fila({ fila }: { fila: FilaDespensa }) {
  const { cambiar } = useApp();
  const { ing, cantidad, caduca } = fila;
  const [borrador, setBorrador] = useState(texto(cantidad));
  const [error, setError] = useState<string | null>(null);
  const guardar = () => {
    if (borrador === texto(cantidad)) return; // sin cambios (p. ej. 4,6 ud tras una compra): ni error ni escritura
    const r = leerCantidad(borrador, ing.unidad);
    if ('error' in r) { setError(r.error); return; }
    setError(null);
    setBorrador(texto(r.n));
    if (r.n !== cantidad) cambiar((e) => ponerCantidad(e, ing.id, r.n, ing.basico));
  };
  return (
    <li className="flex flex-col gap-2 rounded-2xl bg-superficie p-3">
      <span className="font-medium">{ing.nombre}</span>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <Campo
          etiqueta={`Cantidad (${ing.unidad})`} aria-label={`Cantidad (${ing.unidad}) de ${ing.nombre}`} error={error ?? undefined}
          inputMode="decimal" autoComplete="off" value={borrador}
          onChange={(ev) => { setBorrador(ev.target.value); setError(null); }}
          onBlur={guardar}
          onKeyDown={(ev) => { if (ev.key === 'Enter') guardar(); }}
        />
        <Opcion
          type="checkbox" etiqueta="Caduca pronto" aria-label={`Caduca pronto: ${ing.nombre}`} checked={caduca}
          onChange={(ev) => cambiar((e) => marcarCaduca(e, ing.id, ev.target.checked))}
        />
        <Boton variante="secundario" aria-label={`Quitar ${ing.nombre}`} onClick={() => cambiar((e) => quitarDeDespensa(e, ing.id, ing.basico))}>Quitar</Boton>
      </div>
    </li>
  );
}

function Anadir({ libres }: { libres: Ingrediente[] }) {
  const { cambiar, cat, estado } = useApp();
  const [nombre, setNombre] = useState('');
  const [cantidad, setCantidad] = useState('');
  const [errores, setErrores] = useState<{ nombre?: string; cantidad?: string }>({});
  const ing = cat.ingredientes.find((i) => normal(i.nombre) === normal(nombre));
  const anadir = (ev: FormEvent) => {
    ev.preventDefault();
    if (!ing) { setErrores({ nombre: 'Elige un ingrediente de la lista.' }); return; }
    if ((estado.despensa[ing.id] ?? 0) > 0) { setErrores({ nombre: 'Ya lo tienes: cambia su cantidad en la lista.' }); return; }
    const r = leerCantidad(cantidad, ing.unidad);
    if ('error' in r) { setErrores({ cantidad: r.error }); return; }
    if (r.n === 0) { setErrores({ cantidad: 'Escribe una cantidad mayor que 0.' }); return; }
    cambiar((e) => ponerCantidad(e, ing.id, r.n, ing.basico));
    setNombre(''); setCantidad(''); setErrores({});
  };
  return (
    <form onSubmit={anadir} noValidate aria-labelledby="anadir-titulo" className="flex flex-col items-start gap-3">
      <h2 id="anadir-titulo" className="text-lg font-medium">Añadir a la despensa</h2>
      <Campo
        etiqueta="Ingrediente" list="ingredientes-despensa" autoComplete="off" value={nombre} error={errores.nombre}
        onChange={(ev) => { setNombre(ev.target.value); setErrores({}); }}
      />
      <datalist id="ingredientes-despensa">{libres.map((i) => <option key={i.id} value={i.nombre} />)}</datalist>
      <Campo
        etiqueta={ing ? `Cantidad (${ing.unidad})` : 'Cantidad'} inputMode="decimal" autoComplete="off" value={cantidad} error={errores.cantidad}
        onChange={(ev) => { setCantidad(ev.target.value); setErrores({}); }}
      />
      <Boton type="submit">Añadir</Boton>
    </form>
  );
}

export function Despensa({ onVolver }: { onVolver: () => void }) {
  const { estado, cat, cambiar } = useApp();
  const secciones = seccionesDespensa(estado, cat);
  const libres = cat.ingredientes.filter((i) => !((estado.despensa[i.id] ?? 0) > 0));
  const basicos = cat.ingredientes.filter((i) => i.basico);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-2">
        <Boton variante="secundario" onClick={onVolver}>Volver</Boton>
        <h1 className="text-2xl font-medium">Despensa</h1>
        <p className="text-tenue">Los cambios cuentan la próxima vez que generes la semana.</p>
      </div>

      {secciones.length === 0 && <p className="text-tenue">Tu despensa está vacía: añade lo que tengas en casa.</p>}
      {secciones.map((s, n) => (
        <section key={s.seccion} aria-labelledby={`despensa-seccion-${n}`} className="flex flex-col gap-2">
          <h2 id={`despensa-seccion-${n}`} className="text-lg font-medium">{mayuscula(s.seccion)}</h2>
          <ul className="flex flex-col gap-2">{s.filas.map((f) => <Fila key={f.ing.id} fila={f} />)}</ul>
        </section>
      ))}

      <Anadir libres={libres} />

      {basicos.length > 0 && (
        <section aria-labelledby="basicos-titulo" className="flex flex-col gap-2">
          <h2 id="basicos-titulo" className="text-lg font-medium">Básicos que doy por tenidos</h2>
          <p className="text-sm text-tenue">Si apagas uno, lo incluiremos en la compra.</p>
          <ul className="flex flex-col gap-2">
            {basicos.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 rounded-2xl bg-superficie px-3">
                <span>{i.nombre}</span>
                <Interruptor nombre={`Doy por tenido: ${i.nombre}`} activo={estado.despensa[i.id] !== 0} onCambio={(v) => cambiar((e) => darBasicoPorTenido(e, i.id, v))} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
