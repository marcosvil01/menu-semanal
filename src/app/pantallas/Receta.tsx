import { useEffect, useRef, useState } from 'react';
import { frasesAlergenos } from '../datos/alergenos';
import { hayPreciosReales } from '../datos/entrada';
import { claveDe, tandaDe, vistaReceta } from '../datos/receta';
import { num } from '../datos/texto';
import { costeRacionDeSemana, textoCoste } from '../datos/semana';
import { useApp } from '../estado/contexto';
import { Boton } from '../ui/Boton';
import { Titulo } from '../ui/Titulo';

const soltar = async (s: WakeLockSentinel) => { try { await s.release(); } catch { /* ya estaba suelto */ } };

export function Receta({ clave, onVolver }: { clave: string; onVolver: () => void }) {
  const { estado, cat, hoy } = useApp();
  const comida = estado.semana?.resultado.comidas.find((c) => claveDe(c) === clave);
  const vista = comida ? vistaReceta(comida, cat, estado.personas) : null;

  const hayWakeLock = 'wakeLock' in navigator;
  const lock = useRef<WakeLockSentinel | null>(null);
  const pidiendo = useRef(false);
  const vivo = useRef(true);
  const [activa, setActiva] = useState(false);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
      const s = lock.current;
      lock.current = null;
      if (s) void soltar(s);
    };
  }, []);

  async function alternar() {
    if (lock.current) {
      const s = lock.current;
      lock.current = null;
      setActiva(false);
      await soltar(s);
      return;
    }
    if (pidiendo.current) return;
    pidiendo.current = true;
    setFallo(false);
    try {
      const s = await navigator.wakeLock.request('screen');
      if (!vivo.current) { await soltar(s); return; }
      lock.current = s;
      setActiva(true);
      // El navegador la suelta solo al ocultar la pestaña: el botón vuelve a reflejarlo.
      s.addEventListener('release', () => { if (lock.current === s) { lock.current = null; if (vivo.current) setActiva(false); } });
    } catch {
      if (vivo.current) setFallo(true);
    } finally {
      pidiendo.current = false;
    }
  }

  if (!comida || !vista) {
    return (
      <div className="flex flex-col items-start gap-3">
        <Titulo>Receta</Titulo>
        <p role="status">No encontramos esa comida.</p>
        <Boton onClick={onVolver}>Volver a la semana</Boton>
      </div>
    );
  }

  const { receta, raciones, ingredientes, variantes } = vista;
  const tanda = tandaDe(comida, estado.semana?.resultado.comidas ?? []);
  const sobras = tanda?.sobras === true; // se come lo que ya se cocinó: ni pasos, ni coste, ni modo cocina
  const coste = sobras ? null : costeRacionDeSemana(estado, cat, hoy)(receta);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Titulo>{receta.nombre}</Titulo>
        <p className="text-tenue">{num(raciones)} {raciones === 1 ? 'ración' : 'raciones'}</p>
        {tanda && <p className="font-medium">{tanda.texto}</p>}
        {!sobras && <p className="text-tenue">{receta.tiempoMin} min</p>}
        {sobras ? null : coste !== null ? <p className="text-tenue">Coste por ración: {textoCoste(estado, coste)}</p> : hayPreciosReales(estado) && <p className="text-tenue">Sin precio completo</p>}
      </div>

      <div className="flex flex-col gap-1 rounded-2xl bg-superficie p-3">
        {frasesAlergenos(comida, receta, cat).map((f, n) => <p key={n} className="text-sm">{f}</p>)}
        <p className="text-sm">Revisa siempre la etiqueta.</p>
      </div>

      <section aria-labelledby="receta-ingredientes" className="flex flex-col gap-2">
        <h2 id="receta-ingredientes" className="text-lg font-medium">{sobras ? 'Lleva' : 'Ingredientes'}</h2>
        <ul className="flex flex-col gap-1">
          {ingredientes.map((i, n) => (
            <li key={n} className="flex justify-between gap-4 rounded-2xl bg-superficie px-3 py-2">
              <span>{i.texto}</span>
              <span className="text-tenue">{i.cantidad}</span>
            </li>
          ))}
        </ul>
      </section>

      {variantes.length > 0 && (
        <section aria-labelledby="receta-variantes" className="flex flex-col gap-2">
          <h2 id="receta-variantes" className="text-lg font-medium">Variantes</h2>
          <ul className="flex flex-col gap-1">
            {variantes.flatMap((v, n) => v.cambios.map((c, m) => <li key={`${n}-${m}`}>{c}</li>))}
          </ul>
        </section>
      )}

      {!sobras && (
        <section aria-labelledby="receta-pasos" className="flex flex-col gap-2">
          <h2 id="receta-pasos" className="text-lg font-medium">Pasos</h2>
          <ol className="flex list-decimal flex-col gap-2 pl-6 text-lg">
            {receta.pasos.map((p, i) => <li key={i}>{p}</li>)}
          </ol>
        </section>
      )}

      <div className="no-imprimir flex flex-wrap gap-2">
        {hayWakeLock && !sobras && <Boton variante="secundario" aria-pressed={activa} onClick={() => void alternar()}>{activa ? 'Apagar pantalla encendida' : 'Mantener la pantalla encendida'}</Boton>}
        <Boton onClick={onVolver}>Volver a la semana</Boton>
      </div>
      {fallo && <p role="status" className="text-sm text-aviso">No se ha podido mantener la pantalla encendida.</p>}
    </div>
  );
}
