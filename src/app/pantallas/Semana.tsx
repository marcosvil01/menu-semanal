import { useEffect, useRef, useState } from 'react';
import { ALERGENOS, alergenosDeReceta, type AlergenoId, type Catalogo, type ComidaPlan, type NivelAlergeno, type Receta, type Resultado } from '../../core';
import { alternativas } from '../datos/alternativas';
import { cadenasDe, entradaDesdeEstado, hayPreciosReales, huecosDeAjustes, lunesDe } from '../datos/entrada';
import type { Clave } from '../datos/estado';
import { useApp } from '../estado/contexto';
import { ALERGENO_NOMBRE, CATEGORIA_NOMBRE, DIAS, euros, FRANJA_NOMBRE, FRANJA_PLURAL } from '../textos';
import { Boton } from '../ui/Boton';

type Fijadas = Partial<Record<Clave, string>>;
const GRAVEDAD: Record<NivelAlergeno, number> = { trazas: 1, desconocido: 2, contiene: 3 };
const ROTULO: [NivelAlergeno, string][] = [['contiene', 'Contiene'], ['trazas', 'Puede contener'], ['desconocido', 'Sin datos']];
const claveDe = (c: ComidaPlan) => `${c.dia}-${c.franja}` as Clave;
const sinCentimos = (n: number) => euros(n).replace(',00', '');

/** Peor nivel de cada alérgeno entre las variantes que come cada comensal, en frases ("Contiene: gluten, huevo"). */
function frasesAlergenos(c: ComidaPlan, receta: Receta | undefined, cat: Catalogo): string[] {
  if (!receta) return [];
  const peor = new Map<AlergenoId, NivelAlergeno>();
  for (const vid of new Set(c.comensales.map((m) => m.variante))) {
    const mapa = alergenosDeReceta(receta, cat, receta.variantes?.find((v) => v.id === vid));
    for (const a of ALERGENOS) {
      const n = mapa[a];
      const previo = peor.get(a);
      if (n && (!previo || GRAVEDAD[n] > GRAVEDAD[previo])) peor.set(a, n);
    }
  }
  return ROTULO.flatMap(([nivel, rotulo]) => {
    const lista = ALERGENOS.filter((a) => peor.get(a) === nivel).map((a) => ALERGENO_NOMBRE[a].toLowerCase());
    return lista.length ? [`${rotulo}: ${lista.join(', ')}`] : [];
  });
}

function mensajeFallo(r: Exclude<Resultado, { ok: true }>, presupuesto: number | null): string {
  if (r.motivo === 'presupuesto') return `Con ${sinCentimos(presupuesto ?? 0)} no llega: lo más barato que encontramos es ${euros(r.minimo)}.`;
  if (r.motivo === 'pocas_recetas') return `Solo hay ${r.disponibles} recetas posibles para ${FRANJA_PLURAL[r.franja]} con vuestras restricciones; hacen falta ${r.necesarias}.`;
  return r.detalle;
}

function Hoja({ titulo, opciones, onElegir, onCerrar }: { titulo: string; opciones: Receta[]; onElegir: (r: Receta) => void; onCerrar: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    return () => antes?.focus();
  }, []);
  return (
    <div className="fixed inset-0 z-20 flex items-end bg-tinta/40" onClick={onCerrar}>
      <div
        ref={panel} role="dialog" aria-modal="true" aria-labelledby="hoja-titulo" tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') onCerrar(); }}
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
              </button>
            </li>
          ))}
        </ul>
        <Boton variante="secundario" onClick={onCerrar}>Cerrar</Boton>
      </div>
    </div>
  );
}

export function Semana() {
  const { estado, cat, motor, hoy, cambiar } = useApp();
  const [generando, setGenerando] = useState(false);
  const [fallo, setFallo] = useState<{ texto: string; reintentar: boolean } | null>(null);
  const [cambiando, setCambiando] = useState<Clave | null>(null);
  const ultima = useRef<Fijadas>({});
  const { semana } = estado;

  async function generar(fijadas: Fijadas) {
    ultima.current = fijadas;
    setGenerando(true);
    setFallo(null);
    try {
      const cadenas = cadenasDe(estado.ajustes);
      const entrada = { ...entradaDesdeEstado(estado, cat, hoy, cadenas), huecos: huecosDeAjustes(estado.ajustes, estado.personas, fijadas) };
      const r = await motor.generar(entrada);
      if (r.ok) cambiar((e) => ({ ...e, semana: { creada: hoy, lunes: lunesDe(hoy), cadenas, resultado: r, fijadas, tachados: [], comprada: false } }));
      else setFallo({ texto: mensajeFallo(r, estado.ajustes.presupuesto), reintentar: false });
    } catch (e) {
      setFallo({ texto: `No hemos podido preparar la semana. ${e instanceof Error ? e.message : ''}`.trim(), reintentar: true });
    } finally {
      setGenerando(false);
    }
  }

  const alternar = (c: ComidaPlan) => cambiar((e) => {
    if (!e.semana) return e;
    const fijadas = { ...e.semana.fijadas };
    if (fijadas[claveDe(c)] === undefined) fijadas[claveDe(c)] = c.receta; else delete fijadas[claveDe(c)];
    return { ...e, semana: { ...e.semana, fijadas } };
  });

  // La elegida va en su hueco y las demás comidas se quedan como están.
  const elegir = (clave: Clave, r: Receta) => {
    if (!semana) return;
    setCambiando(null);
    void generar({ ...Object.fromEntries(semana.resultado.comidas.map((c) => [claveDe(c), c.receta])), [clave]: r.id });
  };

  const resultado = semana?.resultado;
  const recetas = new Map(cat.recetas.map((r) => [r.id, r]));
  const contar = (cat1: 'legumbre' | 'pescado') => resultado?.comidas.filter((c) => c.franja !== 'desayuno' && !c.sobrasDe && recetas.get(c.receta)?.categoria === cat1).length ?? 0;

  return (
    <div className="flex flex-col gap-4">
      {!hayPreciosReales(estado) && <p className="rounded-2xl bg-superficie p-3 text-sm text-aviso">Precios orientativos: añade los tuyos para un coste real.</p>}
      {generando && <p role="status" aria-live="polite" className="text-tenue">Preparando tu semana…</p>}
      {fallo && (
        <div role="alert" className="flex flex-col items-start gap-2 rounded-2xl bg-superficie p-3 text-peligro">
          <p>{fallo.texto}</p>
          {fallo.reintentar && <Boton variante="secundario" onClick={() => void generar(ultima.current)}>Reintentar</Boton>}
        </div>
      )}
      {!semana && <Boton disabled={generando} onClick={() => void generar({})} className="self-start">Crear la semana</Boton>}

      {resultado && semana && (
        <>
          <div className="flex flex-col gap-1 rounded-2xl bg-superficie p-3">
            <p className="font-medium">Compra: {euros(resultado.euros)}{estado.ajustes.presupuesto !== null && ` de ${sinCentimos(estado.ajustes.presupuesto)}`}</p>
            {resultado.costeIncompleto && <p className="text-sm text-aviso">Coste incompleto: faltan precios de algunos ingredientes.</p>}
            <p className="text-sm text-tenue">{CATEGORIA_NOMBRE.legumbre} {contar('legumbre')} · {CATEGORIA_NOMBRE.pescado} {contar('pescado')}</p>
            {resultado.avisos.length > 0 && <ul className="list-disc pl-5 text-sm text-aviso">{resultado.avisos.map((a) => <li key={a}>{a}</li>)}</ul>}
          </div>
          <Boton variante="secundario" disabled={generando} onClick={() => void generar(semana.fijadas)} className="self-start">Rehacer lo no fijado</Boton>

          {DIAS.map((dia, i) => {
            const delDia = resultado.comidas.filter((c) => c.dia === i);
            return (
              <section key={dia} aria-labelledby={`dia-${i}`} className="flex flex-col gap-2">
                <h2 id={`dia-${i}`} className="text-lg font-medium">{dia}</h2>
                {delDia.length === 0 && <p className="text-sm text-tenue">Sin comidas</p>}
                <ul className="flex flex-col gap-2">
                  {delDia.map((c) => {
                    const receta = recetas.get(c.receta);
                    const clave = claveDe(c);
                    const fijada = semana.fijadas[clave] !== undefined;
                    return (
                      <li key={clave} className="flex flex-col gap-1 rounded-2xl bg-superficie p-3">
                        <p className="text-sm text-tenue">{FRANJA_NOMBRE[c.franja]}</p>
                        <p id={`nombre-${clave}`} className="font-medium">{receta?.nombre ?? c.receta}</p>
                        {c.sobrasDe && <p className="text-sm text-tenue">Sobras del {DIAS[c.sobrasDe.dia]!.toLowerCase()}</p>}
                        {frasesAlergenos(c, receta, cat).map((f) => <p key={f} className="text-sm">{f}</p>)}
                        <div className="flex gap-2 pt-1">
                          <Boton variante="secundario" aria-pressed={fijada} aria-describedby={`nombre-${clave}`} onClick={() => alternar(c)}>{fijada ? 'Soltar' : 'Fijar'}</Boton>
                          <Boton variante="secundario" disabled={generando} aria-describedby={`nombre-${clave}`} onClick={() => setCambiando(clave)}>Cambiar</Boton>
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
          onElegir={(r) => elegir(cambiando, r)}
          onCerrar={() => setCambiando(null)}
        />
      )}
    </div>
  );
}
