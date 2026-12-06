import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComidaPlan, Franja, Receta } from '../../core';
import { frasesAlergenos } from '../datos/alergenos';
import { alternativas, clavesDeTandas, fijadasParaCambio, fijadasParaFuera, frasesDeAlternativa } from '../datos/alternativas';
import { hayPreciosReales } from '../datos/entrada';
import { claveDe } from '../datos/receta';
import { sinPrecios } from '../datos/lista';
import { costeRacionDeSemana, mover, porQue, puedeMover, racionesDe, textoCoste, textoRaciones } from '../datos/semana';
import type { Clave, SemanaGuardada } from '../datos/estado';
import { useApp } from '../estado/contexto';
import { CATEGORIA_NOMBRE, DIAS, euros, FRANJA_NOMBRE, sinCentimos } from '../textos';
import { Boton } from '../ui/Boton';
import { Dialogo } from '../ui/Dialogo';

const FRANJAS: readonly Franja[] = ['desayuno', 'comida', 'cena'];

const SIN_PRECIO = /^Sin precio para (.+): no está incluido en el total.$/;

/** Sin el aviso de precios orientativos del núcleo (la app pone el suyo) y con los «Sin precio para X» juntos en una línea, donde estaba el primero. */
function avisosDeSemana(avisos: string[]): string[] {
  const sinPrecio = avisos.flatMap((a) => SIN_PRECIO.exec(a)?.[1] ?? []);
  let puesto = false;
  return avisos.flatMap((a) => {
    if (a.startsWith('Precios orientativos')) return [];
    if (!SIN_PRECIO.test(a)) return [a];
    if (puesto) return [];
    puesto = true;
    return [`Sin precio (no cuentan en el total): ${sinPrecio.join(', ')}.`];
  });
}

const ENFOCABLES = 'button:not(:disabled)';

function Hoja({ titulo, opciones, alergenos, onElegir, onCerrar }: { titulo: string; opciones: Receta[]; alergenos: (r: Receta) => string[]; onElegir: (r: Receta) => void; onCerrar: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    return () => antes?.focus();
  }, []);
  // El foco no sale de la hoja: Tab y Shift+Tab dan la vuelta entre sus botones.
  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') return onCerrar();
    if (e.key !== 'Tab' || !panel.current) return;
    const f = [...panel.current.querySelectorAll<HTMLElement>(ENFOCABLES)];
    const primero = f[0], ultimo = f[f.length - 1], ahora = document.activeElement;
    if (!primero || !ultimo) return;
    if (e.shiftKey && (ahora === primero || ahora === panel.current)) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && ahora === ultimo) { e.preventDefault(); primero.focus(); }
  };
  return (
    <div className="fixed inset-0 z-20 flex items-end bg-tinta/40" onClick={onCerrar}>
      <div
        ref={panel} role="dialog" aria-modal="true" aria-labelledby="hoja-titulo" tabIndex={-1}
        onClick={(e) => e.stopPropagation()} onKeyDown={teclas}
        className="flex max-h-[80dvh] w-full flex-col gap-3 overflow-y-auto rounded-t-3xl bg-fondo p-4 outline-none"
      >
        <h2 id="hoja-titulo" className="text-lg font-medium">{titulo}</h2>
        {opciones.length === 0 && <p className="text-tenue">No hay otras recetas posibles para este hueco.</p>}
        <ul className="flex flex-col gap-2">
          {opciones.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => onElegir(r)} className="flex min-h-11 w-full flex-col items-start rounded-2xl bg-superficie px-4 py-2 text-left focus-visible:outline-2 focus-visible:outline-acento">
                <span className="font-medium">{r.nombre}</span>
                <span className="text-sm text-tenue">{r.tiempoMin} min</span>
                {alergenos(r).map((f) => <span key={f} className="text-sm">{f}</span>)}
              </button>
            </li>
          ))}
        </ul>
        <Boton variante="secundario" onClick={onCerrar}>Cerrar</Boton>
      </div>
    </div>
  );
}

/** Huecos a los que se puede llevar una comida; los que no valen salen desactivados con su motivo. */
function HojaMover({ desde, semana, onElegir, onCerrar }: { desde: Clave; semana: SemanaGuardada; onElegir: (hasta: Clave) => void; onCerrar: () => void }) {
  const { estado, cat } = useApp();
  const recetas = new Map(cat.recetas.map((r) => [r.id, r]));
  const nombre = (c: ComidaPlan) => recetas.get(c.receta)?.nombre ?? c.receta;
  const quien = semana.resultado.comidas.find((c) => claveDe(c) === desde);
  const destinos = DIAS.flatMap((dia, d) => FRANJAS.flatMap((franja) => {
    const clave = `${d}-${franja}` as Clave;
    const hay = semana.resultado.comidas.find((c) => claveDe(c) === clave);
    if (clave === desde || (!hay && !estado.ajustes.comidas[franja][d] && !semana.fuera.includes(clave))) return [];
    return [{ clave, dia, franja, hay, valido: puedeMover(semana, cat, estado.ajustes, desde, clave) }];
  }));
  return (
    <Dialogo titulo={`Mover ${quien ? nombre(quien) : 'la comida'}`} onCerrar={onCerrar}>
      <ul className="flex max-h-[60dvh] flex-col gap-2 overflow-y-auto">
        {destinos.map(({ clave, dia, franja, hay, valido }) => (
          <li key={clave} className="flex flex-col gap-1">
            {/* Los que no valen siguen a la vista y en el orden del teclado, con su motivo enlazado; pulsarlos no hace nada. */}
            <button
              type="button" aria-disabled={!valido.ok} aria-describedby={valido.ok ? undefined : `motivo-${clave}`} onClick={() => valido.ok && onElegir(clave)}
              className="flex min-h-11 w-full flex-col items-start rounded-2xl bg-superficie px-4 py-2 text-left border border-transparent focus-visible:outline-2 focus-visible:outline-acento aria-disabled:cursor-not-allowed aria-disabled:border-dashed aria-disabled:border-tenue"
            >
              <span className="font-medium">{dia} · {FRANJA_NOMBRE[franja].toLowerCase()}</span>
              <span className="text-sm text-tenue">{hay ? nombre(hay) : semana.fuera.includes(clave) ? 'Fuera de casa' : 'Hueco libre'}</span>
            </button>
            {!valido.ok && <p id={`motivo-${clave}`} className="px-4 text-sm text-aviso">{valido.motivo}</p>}
          </li>
        ))}
      </ul>
      <Boton variante="secundario" onClick={onCerrar}>Cerrar</Boton>
    </Dialogo>
  );
}

export function Semana() {
  const { estado, cat, hoy, cambiar, generar, reintentar, generando, comparando, fallo } = useApp();
  const ocupado = generando || comparando; // el motor hace una sola cosa a la vez
  const [cambiando, setCambiando] = useState<Clave | null>(null);
  const [moviendo, setMoviendo] = useState<Clave | null>(null);
  const [pendiente, setPendiente] = useState<(() => void) | null>(null); // lo que se hará si, con la compra ya hecha, el usuario sigue adelante
  const enfocarTrasMover = useRef(false);
  const costeRacion = useMemo(() => costeRacionDeSemana(estado, cat, hoy), [estado, cat, hoy]);
  const aviso = useRef<HTMLParagraphElement>(null);
  const encabezado = useRef<HTMLHeadingElement>(null);
  const enfocarAviso = useRef(false);
  const enfocarEncabezado = useRef(false);
  const { semana } = estado;

  // Tras elegir en la hoja, el foco va al mensaje de estado (los botones quedan deshabilitados mientras se genera) y, al terminar, al encabezado: nunca cae en body.
  useEffect(() => {
    if (generando && enfocarAviso.current) { enfocarAviso.current = false; enfocarEncabezado.current = true; aviso.current?.focus(); }
    else if (!generando && enfocarEncabezado.current) { enfocarEncabezado.current = false; encabezado.current?.focus(); }
  }, [generando]);
  // Tras mover, la comida cambia de sitio y el botón que abrió la hoja ya no es el mismo: el foco va al encabezado.
  useEffect(() => {
    if (!moviendo && enfocarTrasMover.current) { enfocarTrasMover.current = false; encabezado.current?.focus(); }
  }, [moviendo]);

  /** Rehacer la semana tras comprar deja la despensa y la lista desfasadas: antes de hacerlo se avisa. */
  const conConfirmacion = (accion: () => void) => (semana?.comprada ? setPendiente(() => accion) : accion());

  const alternar = (c: ComidaPlan) => cambiar((e) => {
    if (!e.semana) return e;
    const fijadas = { ...e.semana.fijadas };
    if (fijadas[claveDe(c)] === undefined) fijadas[claveDe(c)] = c.receta; else delete fijadas[claveDe(c)];
    return { ...e, semana: { ...e.semana, fijadas } };
  });

  const elegir = (clave: Clave, r: Receta) => {
    if (!semana) return;
    setCambiando(null);
    enfocarAviso.current = true;
    // Al generador van las fijadas del cambio; lo que se guarda son las del usuario más la elegida.
    void generar(fijadasParaCambio(semana, clave, r.id), { ...semana.fijadas, [clave]: r.id });
  };

  const comoFuera = (clave: Clave) => {
    if (!semana) return;
    enfocarAviso.current = true;
    const suyas = { ...semana.fijadas };
    delete suyas[clave];
    // El hueco solo pasa a «fuera» si la semana nueva sale bien; la otra mitad de una tanda queda libre.
    void generar(fijadasParaFuera(semana, clave), suyas, [...semana.fuera, clave]);
  };

  const volverAPlanificar = (clave: Clave) => {
    if (!semana) return;
    enfocarAviso.current = true;
    void generar(fijadasParaFuera(semana, clave), semana.fijadas, semana.fuera.filter((k) => k !== clave));
  };

  const hacerMover = (desde: Clave, hasta: Clave) => {
    enfocarTrasMover.current = true;
    setMoviendo(null);
    cambiar((e) => (e.semana && puedeMover(e.semana, cat, e.ajustes, desde, hasta).ok ? { ...e, semana: mover(e.semana, desde, hasta) } : e));
  };

  const resultado = semana?.resultado;
  const recetas = new Map(cat.recetas.map((r) => [r.id, r]));
  const tandas = resultado ? clavesDeTandas(resultado.comidas) : new Set<Clave>();
  const contar = (categoria: 'legumbre' | 'pescado') => resultado?.comidas.filter((c) => c.franja !== 'desayuno' && !c.sobrasDe && recetas.get(c.receta)?.categoria === categoria).length ?? 0;
  const avisos = avisosDeSemana(resultado?.avisos ?? []);

  return (
    <div className="flex flex-col gap-4">
      {!hayPreciosReales(estado) && <p className="rounded-2xl bg-superficie p-3 text-sm text-aviso">Precios orientativos: añade los tuyos para un coste real.</p>}
      {generando && <p ref={aviso} tabIndex={-1} role="status" aria-live="polite" className="text-tenue outline-none">Preparando tu semana…</p>}
      {fallo && (
        <div role="alert" className="flex flex-col items-start gap-2 rounded-2xl bg-superficie p-3 text-peligro">
          <p>{fallo.texto}</p>
          {fallo.reintentar && <Boton variante="secundario" disabled={ocupado} onClick={() => void reintentar()}>Reintentar</Boton>}
        </div>
      )}
      {!semana && <Boton disabled={ocupado} onClick={() => void generar({})} className="self-start">Crear la semana</Boton>}

      {resultado && semana && (
        <>
          <div className="flex flex-col gap-1 rounded-2xl bg-superficie p-3">
            <h2 ref={encabezado} tabIndex={-1} className="sr-only">Tu semana</h2>
            <p className="font-medium">{sinPrecios(resultado.compra) ? 'Compra: sin precios todavía' : <>Compra: {euros(resultado.euros)}{estado.ajustes.presupuesto !== null && ` de ${sinCentimos(estado.ajustes.presupuesto)}`}</>}</p>
            {sinPrecios(resultado.compra) ? <p className="text-sm text-aviso">Sin precios: el total no cuenta.</p> : resultado.costeIncompleto && <p className="text-sm text-aviso">Coste incompleto: faltan precios de algunos ingredientes.</p>}
            <p className="text-sm">Revisa siempre la etiqueta.</p>
            <p className="text-sm text-tenue">{CATEGORIA_NOMBRE.legumbre} {contar('legumbre')} · {CATEGORIA_NOMBRE.pescado} {contar('pescado')}</p>
            {avisos.length > 0 && <ul className="list-disc pl-5 text-sm text-aviso">{avisos.map((a) => <li key={a}>{a}</li>)}</ul>}
          </div>
          <Boton variante="secundario" disabled={ocupado} onClick={() => conConfirmacion(() => void generar(semana.fijadas))} className="self-start">Rehacer lo no fijado</Boton>

          {DIAS.map((dia, i) => {
            // Comidas del día y huecos que se comen fuera, por franja.
            const filas = [
              ...resultado.comidas.filter((c) => c.dia === i).map((c) => ({ franja: c.franja, comida: c as ComidaPlan | null })),
              ...FRANJAS.filter((f) => semana.fuera.includes(`${i}-${f}` as Clave) && estado.ajustes.comidas[f][i]).map((franja) => ({ franja, comida: null })),
            ].sort((a, b) => FRANJAS.indexOf(a.franja) - FRANJAS.indexOf(b.franja));
            return (
              <section key={dia} aria-labelledby={`dia-${i}`} className="flex flex-col gap-2">
                <h2 id={`dia-${i}`} className="text-lg font-medium">{dia}</h2>
                {filas.length === 0 && <p className="text-sm text-tenue">Sin comidas</p>}
                <ul className="flex flex-col gap-2">
                  {filas.map(({ franja, comida: c }) => {
                    if (!c) {
                      const clave = `${i}-${franja}` as Clave;
                      return (
                        <li key={clave} className="flex flex-col gap-1 rounded-2xl bg-superficie p-3">
                          <p className="text-sm text-tenue">{FRANJA_NOMBRE[franja]}</p>
                          <p id={`nombre-${clave}`} className="font-medium">Fuera de casa</p>
                          <div className="flex gap-2 pt-1">
                            <Boton variante="secundario" disabled={ocupado} aria-describedby={`nombre-${clave}`} onClick={() => conConfirmacion(() => volverAPlanificar(clave))}>Volver a planificar</Boton>
                          </div>
                        </li>
                      );
                    }
                    const receta = recetas.get(c.receta);
                    const clave = claveDe(c);
                    const fijada = semana.fijadas[clave] !== undefined;
                    const raciones = racionesDe(c);
                    const coste = receta && !c.sobrasDe ? costeRacion(receta) : null; // la tanda se cuenta entera en el hueco que cocina
                    const motivos = porQue(c, estado, cat, hoy);
                    return (
                      <li key={clave} className="flex flex-col gap-1 rounded-2xl bg-superficie p-3">
                        <p className="text-sm text-tenue">{FRANJA_NOMBRE[c.franja]}</p>
                        <p id={`nombre-${clave}`} className="font-medium"><a href={`#receta/${clave}`} className="inline-flex min-h-11 items-center underline decoration-from-font underline-offset-4 focus-visible:outline-2 focus-visible:outline-acento">{receta?.nombre ?? c.receta}</a></p>
                        <p className="text-sm text-tenue"><span>{textoRaciones(raciones)}</span>{coste !== null && <> · <span>{textoCoste(estado, coste * raciones)}</span></>}{c.sobrasDe && <> · <span>Ya contado en el {DIAS[c.sobrasDe.dia]!.toLowerCase()}</span></>}</p>
                        {c.sobrasDe && <p className="text-sm text-tenue">Sobras del {DIAS[c.sobrasDe.dia]!.toLowerCase()}</p>}
                        {frasesAlergenos(c, receta, cat).map((f) => <p key={f} className="text-sm">{f}</p>)}
                        {tandas.has(clave) && <p className="text-sm text-tenue">Se cocina una vez para dos comidas.</p>}
                        {motivos.length > 0 && (
                          <details className="text-sm">
                            <summary className="flex min-h-11 cursor-pointer items-center focus-visible:outline-2 focus-visible:outline-acento">¿Por qué este plato?</summary>
                            <ul className="list-disc pl-5">{motivos.map((m) => <li key={m}>{m}</li>)}</ul>
                          </details>
                        )}
                        <div className="flex flex-wrap gap-2 pt-1">
                          {!tandas.has(clave) && (
                            <Boton variante="secundario" disabled={generando} aria-pressed={fijada} aria-describedby={`nombre-${clave}`} onClick={() => alternar(c)}>{fijada ? 'Soltar' : 'Fijar'}</Boton>
                          )}
                          <Boton variante="secundario" disabled={ocupado} aria-describedby={`nombre-${clave}`} onClick={() => conConfirmacion(() => setCambiando(clave))}>Cambiar</Boton>
                          {!tandas.has(clave) && <Boton variante="secundario" disabled={ocupado} aria-describedby={`nombre-${clave}`} onClick={() => setMoviendo(clave)}>Mover</Boton>}
                          <Boton variante="secundario" disabled={ocupado} aria-describedby={`nombre-${clave}`} onClick={() => conConfirmacion(() => comoFuera(clave))}>Como fuera</Boton>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </>
      )}

      {cambiando && semana && (
        <Hoja
          titulo="Cambiar por otra receta"
          opciones={alternativas(estado, cat, hoy, cambiando)}
          alergenos={(r) => frasesDeAlternativa(estado.personas, r, cat)}
          onElegir={(r) => elegir(cambiando, r)}
          onCerrar={() => setCambiando(null)}
        />
      )}

      {pendiente && (
        <Dialogo titulo="¿Seguir?" onCerrar={() => setPendiente(null)}>
          <p className="text-tenue">Ya compraste esta semana: la lista nueva no tendrá en cuenta lo que compraste.</p>
          <Boton onClick={() => { const seguir = pendiente; setPendiente(null); seguir(); }}>Seguir</Boton>
          <Boton variante="secundario" onClick={() => setPendiente(null)}>Cancelar</Boton>
        </Dialogo>
      )}

      {moviendo && semana && <HojaMover desde={moviendo} semana={semana} onElegir={(hasta) => hacerMover(moviendo, hasta)} onCerrar={() => setMoviendo(null)} />}
    </div>
  );
}
