import { useEffect, useRef, useState } from 'react';
import type { ComparacionSuper } from '../../core';
import { hayPreciosReales } from '../datos/entrada';
import { despensaTrasCompra, lineasPorSuper, lineas, mayuscula, sinPrecios, textoLista, type SeccionCompra } from '../datos/lista';
import { useApp } from '../estado/contexto';
import { CADENA_NOMBRE, euros } from '../textos';
import { ErrorMotor, textoFalloMotor } from '../motor/motor';
import { Boton } from '../ui/Boton';
import { Dialogo } from '../ui/Dialogo';

type Comparacion = { t: 'inactiva' } | { t: 'fallo'; texto: string } | { t: 'lista'; filas: string[] };

const filaDe = (c: ComparacionSuper): string => {
  const quien = c.cadenas.map((x) => CADENA_NOMBRE[x]).join(' + ');
  if (!c.resultado.ok) return `${quien} · ${c.resultado.motivo === 'presupuesto' ? 'no llega' : 'no hay menú posible'}`;
  return `${quien} · ${euros(c.resultado.euros)}${c.resultado.costeIncompleto ? ' · coste incompleto' : ''}`;
};

function Confirmar({ onSi, onNo }: { onSi: () => void; onNo: () => void }) {
  return (
    <Dialogo titulo="¿Ya has hecho esta compra?" onCerrar={onNo}>
      <p className="text-tenue">Tu despensa se actualiza: se descuenta lo que usa la semana y se suma lo que sobre de cada envase.</p>
      <Boton onClick={onSi}>Sí, ya lo he comprado</Boton>
      <Boton variante="secundario" onClick={onNo}>Cancelar</Boton>
    </Dialogo>
  );
}

function Seccion({ s, id, nivel, tachados, onTachar }: { s: SeccionCompra; id: string; nivel: 2 | 3; tachados: Set<string>; onTachar: (id: string) => void }) {
  const Titulo = nivel === 2 ? 'h2' : 'h3';
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <Titulo id={id} className="text-lg font-medium">{mayuscula(s.seccion)}</Titulo>
      <ul className="flex flex-col gap-2">
        {s.items.map((i) => (
          <li key={i.id} className="flex items-start gap-2 rounded-2xl bg-superficie px-3">
            <label className="flex min-h-11 flex-1 items-start gap-2 py-2">
              <input type="checkbox" checked={tachados.has(i.id)} onChange={() => onTachar(i.id)} className="mt-0.5 size-5 shrink-0 accent-acento focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento" />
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
  );
}

export function Compra() {
  const { estado, cat, cambiar, generando, comparar: compararSupers, comparando } = useApp();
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
  // Con dos súpers la lista va agrupada por súper (los de la semana, no los de los ajustes de ahora).
  const porSuper = semana.cadenas.length > 1;
  const grupos = porSuper ? lineasPorSuper(compra, cat, semana.cadenas) : [{ cadena: null, secciones: lineas(compra, cat) }];
  const texto = textoLista(compra, cat, porSuper ? semana.cadenas : undefined);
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
    setComparacion({ t: 'inactiva' });
    try {
      const r = await compararSupers();
      if (r) setComparacion({ t: 'lista', filas: r.map(filaDe) });
    } catch (err) { setComparacion({ t: 'fallo', texto: err instanceof ErrorMotor && err.tiempo ? textoFalloMotor(err) : 'No se ha podido comparar.' }); }
  };
  const reales = hayPreciosReales(estado);

  return (
    <div className="flex flex-col gap-4">
      {!reales && <p className="rounded-2xl bg-superficie p-3 text-sm text-aviso">Precios orientativos: añade los tuyos para un coste real.</p>}
      <div className="flex flex-col gap-1 rounded-2xl bg-superficie p-3">
        <p className="font-medium">{sinPrecios(compra) ? 'Total: sin precios todavía' : `Total: ${euros(total)}`}</p>
        {sinPrecios(compra) ? <p className="text-sm text-aviso">Sin precios: el total no cuenta.</p> : costeIncompleto && <p className="text-sm text-aviso">Coste incompleto: faltan precios de algunos ingredientes.</p>}
      </div>

      {grupos.map((g, k) => {
        const lista = (nivel: 2 | 3) => g.secciones.map((s, n) => <Seccion key={s.seccion} s={s} id={`seccion-${k}-${n}`} nivel={nivel} tachados={tachados} onTachar={tachar} />);
        if (!porSuper) return lista(2);
        return (
          <section key={g.cadena ?? 'sin-precio'} aria-labelledby={`super-${k}`} className="flex flex-col gap-4">
            <h2 id={`super-${k}`} className="text-xl font-medium">{g.cadena ? `En ${CADENA_NOMBRE[g.cadena]}` : 'Sin precio'}</h2>
            {lista(3)}
          </section>
        );
      })}

      <div className="no-imprimir flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Boton onClick={() => void copiar()}>Copiar lista</Boton>
          <Boton variante="secundario" onClick={() => window.print()}>Imprimir</Boton>
          {!semana.comprada && <Boton variante="secundario" disabled={generando || comparando} onClick={() => setConfirmando(true)}>Ya he comprado</Boton>}
        </div>
        <p role="status" className={`empty:hidden ${aviso === 'noCopiada' ? 'text-aviso' : ''}`}>
          {aviso === 'copiada' && 'Lista copiada'}
          {aviso === 'noCopiada' && 'No se ha podido copiar; selecciona el texto a mano.'}
        </p>
        {aviso === 'noCopiada' && <textarea readOnly aria-label="Lista de la compra" value={texto} rows={Math.min(texto.split('\n').length, 12)} className="w-full rounded-2xl bg-superficie p-3 text-sm" />}
        {semana.comprada && <p ref={hecha} tabIndex={-1} role="status" className="text-tenue outline-none">Compra hecha: tu despensa ya está al día.</p>}

        <section aria-labelledby="comparar-titulo" className="flex flex-col items-start gap-2">
          <h2 id="comparar-titulo" className="text-lg font-medium">Comparar súpers</h2>
          <Boton variante="secundario" disabled={!reales || generando || comparando} onClick={() => void comparar()}>Comparar súpers</Boton>
          {!reales && <p className="text-sm text-tenue">Sin precios reales la comparación no es fiable.</p>}
          <p role="status" aria-live="polite" className="text-tenue empty:hidden">{comparando && 'Comparando súpers…'}</p>
          {comparacion.t === 'fallo' && (
            <div role="alert" className="flex flex-col items-start gap-2 text-peligro">
              <p>{comparacion.texto}</p>
              <Boton variante="secundario" onClick={() => void comparar()}>Reintentar</Boton>
            </div>
          )}
          {comparacion.t === 'lista' && <ul className="flex flex-col gap-1">{comparacion.filas.map((f) => <li key={f}>{f}</li>)}</ul>}
        </section>
      </div>

      {confirmando && <Confirmar onNo={() => setConfirmando(false)} onSi={() => { setConfirmando(false); enfocarHecha.current = true; cambiar((e) => despensaTrasCompra(e, cat)); }} />}
    </div>
  );
}
