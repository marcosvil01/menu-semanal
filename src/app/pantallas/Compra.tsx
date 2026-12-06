import { useEffect, useRef, useState } from 'react';
import type { ComparacionSuper } from '../../core';
import { entradaDesdeEstado, hayPreciosReales } from '../datos/entrada';
import { despensaTrasCompra, lineas, mayuscula, textoLista } from '../datos/lista';
import { useApp } from '../estado/contexto';
import { CADENA_NOMBRE, euros } from '../textos';
import { Boton } from '../ui/Boton';

type Comparacion = { t: 'inactiva' } | { t: 'comparando' } | { t: 'fallo' } | { t: 'lista'; filas: string[] };

const filaDe = (c: ComparacionSuper): string => {
  const quien = c.cadenas.map((x) => CADENA_NOMBRE[x]).join(' + ');
  if (!c.resultado.ok) return `${quien} · ${c.resultado.motivo === 'presupuesto' ? 'no llega' : 'no hay menú posible'}`;
  return `${quien} · ${euros(c.resultado.euros)}${c.resultado.costeIncompleto ? ' · coste incompleto' : ''}`;
};

function Confirmar({ onSi, onNo }: { onSi: () => void; onNo: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    return () => antes?.focus();
  }, []);
  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') return onNo();
    if (e.key !== 'Tab' || !panel.current) return;
    const f = [...panel.current.querySelectorAll<HTMLElement>('button')];
    const primero = f[0], ultimo = f[f.length - 1], ahora = document.activeElement;
    if (!primero || !ultimo) return;
    if (e.shiftKey && (ahora === primero || ahora === panel.current)) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && ahora === ultimo) { e.preventDefault(); primero.focus(); }
  };
  return (
    <div className="fixed inset-0 z-20 flex items-end bg-tinta/40" onClick={onNo}>
      <div
        ref={panel} role="dialog" aria-modal="true" aria-labelledby="confirmar-titulo" tabIndex={-1}
        onClick={(e) => e.stopPropagation()} onKeyDown={teclas}
        className="flex w-full flex-col gap-3 rounded-t-3xl bg-fondo p-4 outline-none"
      >
        <h2 id="confirmar-titulo" className="text-lg font-medium">¿Ya has hecho esta compra?</h2>
        <p className="text-tenue">Lo que sobre de cada envase se añadirá a tu despensa.</p>
        <Boton onClick={onSi}>Sí, ya lo he comprado</Boton>
        <Boton variante="secundario" onClick={onNo}>Cancelar</Boton>
      </div>
    </div>
  );
}

export function Compra() {
  const { estado, cat, motor, hoy, cambiar, generando } = useApp();
  const [aviso, setAviso] = useState<'copiada' | 'noCopiada' | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [comparacion, setComparacion] = useState<Comparacion>({ t: 'inactiva' });
  const hecha = useRef<HTMLParagraphElement>(null);
  const enfocarHecha = useRef(false);
  const { semana } = estado;
  // Al confirmar desaparece el botón que tenía el foco: va al aviso, no a body.
  useEffect(() => {
    if (semana?.comprada && enfocarHecha.current) { enfocarHecha.current = false; hecha.current?.focus(); }
  }, [semana?.comprada]);
  if (!semana) return <p className="text-tenue">Aún no hay semana: créala en Semana.</p>;

  const { compra, euros: total, costeIncompleto } = semana.resultado;
  const secciones = lineas(compra, cat);
  const texto = textoLista(compra, cat);
  const tachados = new Set(semana.tachados);

  const tachar = (id: string) => cambiar((e) => {
    if (!e.semana) return e;
    const t = new Set(e.semana.tachados);
    if (!t.delete(id)) t.add(id);
    return { ...e, semana: { ...e.semana, tachados: [...t] } };
  });
  const copiar = async () => {
    try { await navigator.clipboard.writeText(texto); setAviso('copiada'); } catch { setAviso('noCopiada'); }
  };
  const comparar = async () => {
    setComparacion({ t: 'comparando' });
    try {
      const { cadenas: _, ...entrada } = entradaDesdeEstado(estado, cat, hoy, []);
      const r = await motor.comparar(entrada, estado.ajustes.cadenas, estado.ajustes.modoSupers);
      setComparacion({ t: 'lista', filas: r.map(filaDe) });
    } catch { setComparacion({ t: 'fallo' }); }
  };
  const reales = hayPreciosReales(estado);

  return (
    <div className="flex flex-col gap-4">
      {!reales && <p className="rounded-2xl bg-superficie p-3 text-sm text-aviso">Precios orientativos: añade los tuyos para un coste real.</p>}
      <div className="flex flex-col gap-1 rounded-2xl bg-superficie p-3">
        <p className="font-medium">Total: {euros(total)}</p>
        {costeIncompleto && <p className="text-sm text-aviso">Coste incompleto: faltan precios de algunos ingredientes.</p>}
      </div>

      {secciones.map((s, n) => (
        <section key={s.seccion} aria-labelledby={`seccion-${n}`} className="flex flex-col gap-2">
          <h2 id={`seccion-${n}`} className="text-lg font-medium">{mayuscula(s.seccion)}</h2>
          <ul className="flex flex-col gap-2">
            {s.items.map((i) => (
              <li key={i.id} className="flex items-start gap-2 rounded-2xl bg-superficie px-3">
                <label className="flex min-h-11 flex-1 items-start gap-2 py-2">
                  <input type="checkbox" checked={tachados.has(i.id)} onChange={() => tachar(i.id)} className="mt-0.5 size-5 shrink-0 accent-acento focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento" />
                  <span className={`flex flex-col ${tachados.has(i.id) ? 'text-tenue line-through' : ''}`}>
                    <span>{i.texto}</span>
                    <span className="text-sm text-tenue">{i.detalle}</span>
                  </span>
                </label>
                {i.euros !== null && <span className="py-2 text-sm tabular-nums">{euros(i.euros)}</span>}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div className="no-imprimir flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Boton onClick={() => void copiar()}>Copiar lista</Boton>
          <Boton variante="secundario" onClick={() => window.print()}>Imprimir</Boton>
          {!semana.comprada && <Boton variante="secundario" onClick={() => setConfirmando(true)}>Ya he comprado</Boton>}
        </div>
        <p role="status" className={`empty:hidden ${aviso === 'noCopiada' ? 'text-aviso' : ''}`}>
          {aviso === 'copiada' && 'Lista copiada'}
          {aviso === 'noCopiada' && 'No se ha podido copiar; selecciona el texto a mano.'}
        </p>
        {aviso === 'noCopiada' && <textarea readOnly aria-label="Lista de la compra" value={texto} rows={Math.min(texto.split('\n').length, 12)} className="w-full rounded-2xl bg-superficie p-3 text-sm" />}
        {semana.comprada && <p ref={hecha} tabIndex={-1} role="status" className="text-tenue outline-none">Compra hecha: lo que sobra ya está en tu despensa.</p>}

        <section aria-labelledby="comparar-titulo" className="flex flex-col items-start gap-2">
          <h2 id="comparar-titulo" className="text-lg font-medium">Comparar súpers</h2>
          <Boton variante="secundario" disabled={!reales || generando || comparacion.t === 'comparando'} onClick={() => void comparar()}>Comparar súpers</Boton>
          {!reales && <p className="text-sm text-tenue">Sin precios reales la comparación no es fiable.</p>}
          <p role="status" aria-live="polite" className="text-tenue empty:hidden">{comparacion.t === 'comparando' && 'Comparando súpers…'}</p>
          {comparacion.t === 'fallo' && (
            <div role="alert" className="flex flex-col items-start gap-2 text-peligro">
              <p>No se ha podido comparar.</p>
              <Boton variante="secundario" onClick={() => void comparar()}>Reintentar</Boton>
            </div>
          )}
          {comparacion.t === 'lista' && <ul className="flex flex-col gap-1">{comparacion.filas.map((f) => <li key={f}>{f}</li>)}</ul>}
        </section>
      </div>

      {confirmando && <Confirmar onNo={() => setConfirmando(false)} onSi={() => { setConfirmando(false); enfocarHecha.current = true; cambiar(despensaTrasCompra); }} />}
    </div>
  );
}
