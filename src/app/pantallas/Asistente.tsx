import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ALERGENOS, REGLAS_DIETA, racionPorEdad, type AlergenoId, type Catalogo, type Cadena, type DietaId, type Franja, type Persona } from '../../core';
import { CADENAS, type EstadoApp } from '../datos/estado';
import { leerNumero } from '../datos/numeros';
import { ALERGENO_NOMBRE, CADENA_NOMBRE, DIAS, DIETA_NOMBRE, FRANJA_NOMBRE } from '../textos';
import { Boton } from '../ui/Boton';
import { Campo } from '../ui/Campo';
import { CargarCopia } from '../ui/CargarCopia';
import { Interruptor } from '../ui/Interruptor';
import { Opcion } from '../ui/Opcion';
import { Segmentado } from '../ui/Segmentado';

const PASOS = ['Quién come', 'Alergias y dietas', 'Qué comidas', 'Presupuesto y súpers'];
const FRANJAS: Franja[] = ['desayuno', 'comida', 'cena'];
const DIETAS = Object.keys(REGLAS_DIETA) as DietaId[];
const TIEMPOS = [15, 30, 45, 60, 90];
type Nivel = (typeof NIVELES)[number][0];
const NIVELES = [['no', 'No'], ['evitar', 'Evitar'], ['nunca', 'Alergia']] as const;
const grupo = 'flex flex-col gap-1 border-0 p-0 min-w-0';

/** Euros escritos a mano ("60", "72,50"): null si está vacío (sin límite), undefined si no es un número de 0 o más. */
function leerPresupuesto(texto: string): number | null | undefined {
  if (texto.trim() === '') return null;
  return leerNumero(texto, { min: 0 }) ?? undefined;
}

const alternar = <T,>(lista: T[], v: T, on: boolean) => (on ? [...lista.filter((x) => x !== v), v] : lista.filter((x) => x !== v));
/** "Alergias: huevo, leche · Evitar: soja", o "Sin alergias" ("Sin alergias marcadas" con varias personas, donde el resumen es lo que se ve con el detalle cerrado). */
const resumenAlergias = (p: Persona, varias: boolean): string => {
  const lista = (ids: AlergenoId[]) => ALERGENOS.filter((a) => ids.includes(a)).map((a) => ALERGENO_NOMBRE[a].toLowerCase()).join(', ');
  const partes = [p.alergias.length > 0 && `Alergias: ${lista(p.alergias)}`, p.evitar.length > 0 && `Evitar: ${lista(p.evitar)}`].filter(Boolean);
  return partes.length > 0 ? partes.join(' · ') : varias ? 'Sin alergias marcadas' : 'Sin alergias';
};
const nivelDe = (p: Persona, a: AlergenoId): Nivel => (p.alergias.includes(a) ? 'nunca' : p.evitar.includes(a) ? 'evitar' : 'no');

function Seleccion({ etiqueta, valor, onCambio }: { etiqueta: string; valor: number; onCambio: (v: number) => void }) {
  return (
    <label className="flex flex-col gap-1 font-medium">
      {etiqueta}
      <select value={valor} onChange={(e) => onCambio(Number(e.target.value))} className="min-h-11 rounded-xl border border-tenue bg-superficie px-3 font-normal text-tinta focus-visible:outline-2 focus-visible:outline-acento">
        {TIEMPOS.map((t) => <option key={t} value={t}>{t} min</option>)}
      </select>
    </label>
  );
}

/** `copia` (solo la primera vez): ofrece «Ya tengo una copia» en el primer paso; al confirmarla, `onCargar` recibe el estado de la copia. */
export function Asistente({ inicial, onTerminar, onCancelar, enfocarAlMontar, copia }: { inicial: EstadoApp; onTerminar: (e: EstadoApp) => void; onCancelar?: () => void; enfocarAlMontar?: boolean; copia?: { cat: Catalogo; onCargar: (e: EstadoApp) => void } }) {
  const [paso, setPaso] = useState(0);
  const [personas, setPersonas] = useState<Persona[]>(inicial.personas);
  const [ajustes, setAjustes] = useState(() => structuredClone(inicial.ajustes));
  const [nombre, setNombre] = useState('');
  const [edad, setEdad] = useState('');
  const [presupuesto, setPresupuesto] = useState(inicial.ajustes.presupuesto === null ? '' : String(inicial.ajustes.presupuesto).replace('.', ','));
  const [errores, setErrores] = useState<Record<string, string>>({});
  const titulo = useRef<HTMLHeadingElement>(null);
  const pasoPrevio = useRef(enfocarAlMontar ? -1 : paso); // al cargar la página no se roba el foco; tras borrar o editar sí, para no perderlo en body
  useEffect(() => { if (pasoPrevio.current !== paso) { pasoPrevio.current = paso; titulo.current?.focus(); } }, [paso]);

  const cambiarPersona = (id: string, cambio: Partial<Persona>) => setPersonas((ps) => ps.map((p) => (p.id === id ? { ...p, ...cambio } : p)));
  const ajustar = (cambio: Partial<typeof ajustes>) => setAjustes((a) => ({ ...a, ...cambio }));

  /** Añade la persona del formulario; false si no vale (y deja el error bajo el campo). */
  function anadir(): boolean {
    const n = Number(edad);
    const e: Record<string, string> = {};
    if (nombre.trim() === '') e.nombre = 'Escribe un nombre.';
    if (edad.trim() === '' || !Number.isInteger(n)) e.edad = 'Escribe la edad en años, con un número entero.';
    else if (n < 1) e.edad = 'La app es para personas de 1 año o más.';
    else if (n > 120) e.edad = 'La edad no puede pasar de 120 años.';
    setErrores(e);
    if (Object.keys(e).length > 0) return false;
    setPersonas((ps) => [...ps, { id: crypto.randomUUID(), nombre: nombre.trim(), edad: n, racion: racionPorEdad(n), alergias: [], evitar: [], dietas: [], noMeGusta: [] }]);
    setNombre(''); setEdad('');
    return true;
  }

  function validar(): Record<string, string> {
    if (paso === 0 && personas.length === 0) return { personas: 'Añade al menos una persona.' };
    if (paso === 2 && !FRANJAS.some((f) => ajustes.comidas[f].some(Boolean))) return { comidas: 'Activa al menos una comida.' };
    if (paso === 3) {
      const e: Record<string, string> = {};
      if (leerPresupuesto(presupuesto) === undefined) e.presupuesto = 'Escribe una cantidad en euros, o déjalo vacío para no poner límite.';
      if (ajustes.cadenas.length === 0) e.cadenas = 'Elige al menos un súper.';
      if (!/^(\d{5})?$/.test(ajustes.codigoPostal)) e.codigoPostal = 'El código postal tiene 5 cifras.';
      return e;
    }
    return {};
  }

  function siguiente() {
    // Si dejaste a medias a una persona en el formulario, se intenta añadir antes de avanzar.
    if (paso === 0 && (nombre !== '' || edad !== '')) { if (anadir()) setPaso(1); return; }
    const e = validar();
    setErrores(e);
    if (Object.keys(e).length > 0) return;
    if (paso < PASOS.length - 1) { setPaso(paso + 1); return; }
    onTerminar({
      ...inicial, personas, asistenteHecho: true,
      ajustes: { ...ajustes, presupuesto: leerPresupuesto(presupuesto) ?? null, modoSupers: ajustes.cadenas.length > 1 ? ajustes.modoSupers : 'uno' },
    });
  }

  let cuerpo: ReactNode;
  if (paso === 0) {
    cuerpo = (
      <>
        <ul className="flex flex-col gap-2">
          {personas.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 rounded-xl bg-superficie pl-3">
              <span>{p.nombre}, {p.edad} {p.edad === 1 ? 'año' : 'años'} · ración {p.racion.toLocaleString('es-ES')}</span>
              <Boton variante="secundario" aria-label={`Quitar a ${p.nombre}`} onClick={() => setPersonas((ps) => ps.filter((x) => x.id !== p.id))}>Quitar</Boton>
            </li>
          ))}
        </ul>
        {errores.personas && <p role="alert" className="text-sm text-peligro">{errores.personas}</p>}
        <form noValidate className="flex flex-col gap-3" onSubmit={(ev: FormEvent) => { ev.preventDefault(); anadir(); }}>
          <Campo etiqueta="Nombre" value={nombre} error={errores.nombre} autoComplete="off" onChange={(e) => setNombre(e.target.value)} />
          <Campo etiqueta="Edad" type="number" inputMode="numeric" value={edad} error={errores.edad} onChange={(e) => setEdad(e.target.value)} />
          <Boton type="submit" variante="secundario">Añadir persona</Boton>
        </form>
        {copia && <CargarCopia cat={copia.cat} texto="Ya tengo una copia" onCargar={(e) => copia.onCargar(e)} />}
      </>
    );
  } else if (paso === 1) {
    cuerpo = (
      <>
        <p className="text-tenue">Revisa siempre la etiqueta.</p>
        {personas.map((p, i) => (
          <details key={p.id} open={i === 0} className="rounded-xl bg-superficie px-3">
            <summary className="resumen min-h-11 cursor-pointer py-2 focus-visible:outline-2 focus-visible:outline-acento">
              <span className="flex flex-col">
                <span className="text-lg font-medium">{p.nombre}</span>
                <span className="text-sm text-tenue">{resumenAlergias(p, personas.length > 1)}</span>
              </span>
            </summary>
            <div className="flex flex-col gap-3 pb-3">
              <fieldset className={grupo}>
                <legend className="font-medium">Dietas</legend>
                <div className="grid gap-x-2 min-[360px]:grid-cols-2">
                  {DIETAS.map((d) => (
                    <Opcion key={d} type="checkbox" etiqueta={DIETA_NOMBRE[d]} checked={p.dietas.includes(d)} onChange={(e) => cambiarPersona(p.id, { dietas: alternar(p.dietas, d, e.target.checked) })} />
                  ))}
                </div>
              </fieldset>
              <h3 className="font-medium">Alergias</h3>
              <ul className="flex flex-col">
                {ALERGENOS.map((a) => (
                  <li key={a} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 font-medium">{ALERGENO_NOMBRE[a]}</span>
                    <Segmentado
                      nombre={`${ALERGENO_NOMBRE[a]} para ${p.nombre}`} grupo={`${p.id}-${a}`} opciones={NIVELES} valor={nivelDe(p, a)}
                      onCambio={(nivel) => cambiarPersona(p.id, { alergias: alternar(p.alergias, a, nivel === 'nunca'), evitar: alternar(p.evitar, a, nivel === 'evitar') })}
                    />
                  </li>
                ))}
              </ul>
            </div>
          </details>
        ))}
      </>
    );
  } else if (paso === 2) {
    cuerpo = (
      <>
        <table className="w-full">
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Día</span></th>
              {FRANJAS.map((f) => <th key={f} scope="col" className="text-sm font-medium text-tenue">{FRANJA_NOMBRE[f]}</th>)}
            </tr>
          </thead>
          <tbody>
            {DIAS.map((dia, i) => (
              <tr key={dia}>
                <th scope="row" className="text-left font-medium">{dia}</th>
                {FRANJAS.map((f) => (
                  <td key={f} className="text-center">
                    <Interruptor
                      nombre={`${dia}, ${f}`} activo={ajustes.comidas[f][i]}
                      onCambio={(v) => ajustar({ comidas: { ...ajustes.comidas, [f]: ajustes.comidas[f].map((x, j) => (j === i ? v : x)) } })}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {errores.comidas && <p role="alert" className="text-sm text-peligro">{errores.comidas}</p>}
        <Seleccion etiqueta="Tiempo máximo entre semana" valor={ajustes.tiempoEntreSemana} onCambio={(v) => ajustar({ tiempoEntreSemana: v })} />
        <Seleccion etiqueta="Tiempo máximo en fin de semana" valor={ajustes.tiempoFinde} onCambio={(v) => ajustar({ tiempoFinde: v })} />
      </>
    );
  } else {
    cuerpo = (
      <>
        <Campo
          etiqueta="Presupuesto semanal (€)" inputMode="decimal" autoComplete="off" value={presupuesto}
          ayuda="Déjalo vacío si no quieres poner límite." error={errores.presupuesto} onChange={(e) => { setPresupuesto(e.target.value); setErrores((x) => ({ ...x, presupuesto: '' })); }}
        />
        <fieldset className={grupo} aria-describedby={errores.cadenas ? 'ayuda-cadenas error-cadenas' : 'ayuda-cadenas'}>
          <legend className="font-medium">Súpers que tienes cerca</legend>
          <p id="ayuda-cadenas" className="text-sm text-tenue">El primero que marques es tu súper principal.</p>
          {CADENAS.map((c: Cadena) => (
            <Opcion key={c} type="checkbox" etiqueta={CADENA_NOMBRE[c]} nota={ajustes.cadenas[0] === c ? '(principal)' : undefined} checked={ajustes.cadenas.includes(c)} onChange={(e) => ajustar({ cadenas: alternar(ajustes.cadenas, c, e.target.checked) })} />
          ))}
          {errores.cadenas && <p id="error-cadenas" role="alert" className="text-sm text-peligro">{errores.cadenas}</p>}
        </fieldset>
        {ajustes.cadenas.length > 1 && (
          <fieldset className={grupo}>
            <legend className="font-medium">¿Cómo quieres comprar?</legend>
            <Opcion type="radio" name="modo-supers" etiqueta="Todo en un súper" checked={ajustes.modoSupers === 'uno'} onChange={() => ajustar({ modoSupers: 'uno' })} />
            <Opcion type="radio" name="modo-supers" etiqueta="Repartir entre los dos primeros si sale más barato" checked={ajustes.modoSupers === 'hasta2'} onChange={() => ajustar({ modoSupers: 'hasta2' })} />
          </fieldset>
        )}
        <Campo
          etiqueta="Código postal (opcional)" inputMode="numeric" maxLength={5} autoComplete="postal-code" value={ajustes.codigoPostal}
          error={errores.codigoPostal} onChange={(e) => ajustar({ codigoPostal: e.target.value })}
        />
      </>
    );
  }

  return (
    <section aria-labelledby="titulo-paso" className="mx-auto flex max-w-xl flex-col gap-4 p-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))] pr-[calc(1rem+env(safe-area-inset-right))] pl-[calc(1rem+env(safe-area-inset-left))]">
      <p className="text-sm text-tenue">{`Paso ${paso + 1} de ${PASOS.length}`}</p>
      <h2 id="titulo-paso" ref={titulo} tabIndex={-1} className="text-2xl font-medium outline-none">{PASOS[paso]}</h2>
      {cuerpo}
      <div className="mt-2 flex justify-between gap-3">
        <div className="flex gap-3">
          {paso > 0 && <Boton variante="secundario" onClick={() => { setErrores({}); setPaso(paso - 1); }}>Atrás</Boton>}
          {onCancelar && <Boton variante="secundario" onClick={onCancelar}>Cancelar</Boton>}
        </div>
        <Boton onClick={siguiente}>{paso === PASOS.length - 1 ? 'Crear mi semana' : 'Siguiente'}</Boton>
      </div>
    </section>
  );
}
