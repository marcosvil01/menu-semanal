import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ofertasEnCadenas, type Cadena, type Ingrediente } from '../../core';
import { fechaCorta, guardarPrecioUsuario, importarPreciosPersonales, leerEnvase, leerEuros, MSG_ARCHIVO_ILEGIBLE, quitarPrecioUsuario, textoPrecio } from '../datos/precios';
import { normalizar } from '../datos/texto';
import { useApp } from '../estado/contexto';
import { CADENA_NOMBRE, REPO_URL } from '../textos';
import { Boton } from '../ui/Boton';
import { Titulo } from '../ui/Titulo';
import { Campo } from '../ui/Campo';
import { Dialogo } from '../ui/Dialogo';

const MAX_ARCHIVO = 5 * 1024 * 1024;
const AYUDA_ENVASE = { g: 'En gramos, p. ej. 500 para medio kilo.', ml: 'En mililitros, p. ej. 1000 para un litro.', ud: 'En unidades, p. ej. 12 para una docena.' } as const;

function Corregir({ ing, cadena, onCerrar }: { ing: Ingrediente; cadena: Cadena; onCerrar: () => void }) {
  const { cambiar, hoy } = useApp();
  const [precio, setPrecio] = useState('');
  const [envase, setEnvase] = useState('');
  const [errores, setErrores] = useState<{ precio?: string; envase?: string }>({});
  const guardar = (ev: FormEvent) => {
    ev.preventDefault();
    const euros = leerEuros(precio);
    const cantidad = leerEnvase(envase, ing.unidad);
    const fallos = { precio: euros === null ? 'Escribe un precio válido, como 1,35.' : undefined, envase: 'error' in cantidad ? cantidad.error : undefined };
    if (euros === null || 'error' in cantidad) { setErrores(fallos); return; }
    cambiar((e) => guardarPrecioUsuario(e, { cadena, ingrediente: ing.id, euros, cantidad: cantidad.n, fecha: hoy }));
    onCerrar();
  };
  return (
    <form onSubmit={guardar} noValidate className="flex flex-col items-start gap-3">
      <Campo
        etiqueta="Precio (€)" inputMode="decimal" autoComplete="off" autoFocus value={precio} error={errores.precio}
        onChange={(ev) => { setPrecio(ev.target.value); setErrores((x) => ({ ...x, precio: undefined })); }}
      />
      <Campo
        etiqueta={`Cantidad del envase (${ing.unidad})`} inputMode="decimal" autoComplete="off" value={envase} ayuda={AYUDA_ENVASE[ing.unidad]} error={errores.envase}
        onChange={(ev) => { setEnvase(ev.target.value); setErrores((x) => ({ ...x, envase: undefined })); }}
      />
      <div className="flex flex-wrap gap-2">
        <Boton type="submit">Guardar</Boton>
        <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
      </div>
    </form>
  );
}

function FilaCadena({ ing, cadena, abierta, onAbrir, onCerrar }: { ing: Ingrediente; cadena: Cadena; abierta: boolean; onAbrir: () => void; onCerrar: () => void }) {
  const { estado, cat, hoy, cambiar } = useApp();
  const { texto } = textoPrecio(ofertasEnCadenas(ing.id, [cadena], cat, estado.preciosPersonales, estado.preciosUsuario, hoy), ing.unidad);
  const tuyo = estado.preciosUsuario.some((p) => p.cadena === cadena && p.ingrediente === ing.id);
  const nombre = CADENA_NOMBRE[cadena];
  // Al Cancelar o Guardar el foco vuelve a «Corregir», no se pierde. Si la fila se cierra por otra causa (se abre otra, se escribe en el buscador) el foco ya está donde la persona lo puso.
  const fila = useRef<HTMLLIElement>(null);
  const devolverFoco = useRef(false);
  useEffect(() => {
    if (devolverFoco.current && !abierta) { devolverFoco.current = false; fila.current?.querySelector('button')?.focus(); }
  }, [abierta]);
  return (
    <li ref={fila} className="flex flex-col gap-2 rounded-2xl bg-superficie p-3">
      <h3 className="font-medium">{nombre}</h3>
      <p>{texto}</p>
      {abierta ? <Corregir ing={ing} cadena={cadena} onCerrar={() => { devolverFoco.current = true; onCerrar(); }} /> : (
        <div className="flex flex-wrap gap-2">
          <Boton variante="secundario" aria-label={`Corregir precio de ${ing.nombre} en ${nombre}`} onClick={onAbrir}>Corregir</Boton>
          {tuyo && <Boton variante="secundario" aria-label={`Quitar mi precio de ${ing.nombre} en ${nombre}`} onClick={() => cambiar((e) => quitarPrecioUsuario(e, cadena, ing.id))}>Quitar mi precio</Boton>}
        </div>
      )}
    </li>
  );
}

function Buscador() {
  const { estado, cat } = useApp();
  const [nombre, setNombre] = useState('');
  const [abierta, setAbierta] = useState<Cadena | null>(null);
  const ing = cat.ingredientes.find((i) => normalizar(i.nombre) === normalizar(nombre));
  return (
    <section aria-labelledby="precios-buscar" className="flex flex-col gap-3">
      <h2 id="precios-buscar" className="text-lg font-medium">Precio de un ingrediente</h2>
      <Campo
        etiqueta="Ingrediente" list="ingredientes-precios" autoComplete="off" value={nombre}
        ayuda={ing || !nombre.trim() ? undefined : 'Elige un ingrediente de la lista.'}
        onChange={(ev) => { setNombre(ev.target.value); setAbierta(null); }}
      />
      <datalist id="ingredientes-precios">{cat.ingredientes.map((i) => <option key={i.id} value={i.nombre} />)}</datalist>
      {ing && (
        <ul className="flex flex-col gap-2">
          {estado.ajustes.cadenas.map((c) => (
            <FilaCadena key={`${ing.id}:${c}`} ing={ing} cadena={c} abierta={abierta === c} onAbrir={() => setAbierta(c)} onCerrar={() => setAbierta(null)} />
          ))}
        </ul>
      )}
    </section>
  );
}

interface Resultado { importados: { n: number; fecha: string } | null; errores: string[] }

function Importar() {
  const { estado, cat, hoy, cambiar } = useApp();
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [quitando, setQuitando] = useState(false);
  const importar = async (ev: ChangeEvent<HTMLInputElement>) => {
    const entrada = ev.currentTarget;
    const archivo = entrada.files?.[0];
    if (!archivo) return;
    try {
      if (archivo.size > MAX_ARCHIVO) { setResultado({ importados: null, errores: ['El archivo es demasiado grande.'] }); return; }
      const texto = await archivo.text().catch(() => null);
      if (texto === null) { setResultado({ importados: null, errores: [MSG_ARCHIVO_ILEGIBLE] }); return; }
      const { precios, errores, fecha } = importarPreciosPersonales(texto, cat, hoy);
      if (precios.length > 0 && fecha) cambiar((e) => ({ ...e, preciosPersonales: precios }));
      setResultado({ importados: precios.length > 0 && fecha ? { n: precios.length, fecha } : null, errores });
    } finally {
      entrada.value = ''; // permite elegir el mismo archivo otra vez
    }
  };
  const tiene = estado.preciosPersonales.length;
  return (
    <section aria-labelledby="precios-lector" className="flex flex-col items-start gap-3">
      <h2 id="precios-lector" className="text-lg font-medium">Precios leídos en tu ordenador</h2>
      <p className="text-tenue">
        Ejecuta <code>pnpm precios</code> en tu ordenador para leer los precios de las tiendas y elige aquí el archivo que crea
        (<a href={`${REPO_URL}#precios-personales`} target="_blank" rel="noopener noreferrer" className="text-acento underline">README</a>).
      </p>
      <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-superficie px-5 font-medium text-tinta focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-acento">
        Importar archivo de precios
        <input type="file" accept="application/json,.json" onChange={importar} className="sr-only" />
      </label>
      <div role="status" className="flex flex-col gap-1">
        {resultado?.importados && (
          <>
            <p>{resultado.importados.n === 1 ? 'Importado 1 precio' : `Importados ${resultado.importados.n} precios`} (del {fechaCorta(resultado.importados.fecha)}).</p>
            <p className="text-tenue">Los precios nuevos cuentan la próxima vez que generes la semana.</p>
          </>
        )}
      </div>
      {resultado && resultado.errores.length > 0 && (
        <ul role="alert" className="flex flex-col gap-1 text-sm text-peligro">{resultado.errores.map((e) => <li key={e}>{e}</li>)}</ul>
      )}
      {tiene > 0 && (
        <>
          <p className="text-tenue">{tiene === 1 ? 'Tienes 1 precio importado.' : `Tienes ${tiene} precios importados.`}</p>
          <Boton variante="secundario" onClick={() => setQuitando(true)}>Quitar precios importados</Boton>
        </>
      )}
      {quitando && (
        <Dialogo titulo="¿Quitar los precios importados?" onCerrar={() => setQuitando(false)}>
          <p className="text-tenue">Se borran los precios leídos de este navegador; tus precios corregidos a mano se quedan. Podrás importar el archivo otra vez.</p>
          <Boton onClick={() => { cambiar((e) => ({ ...e, preciosPersonales: [] })); setQuitando(false); }}>Sí, quitar</Boton>
          <Boton variante="secundario" onClick={() => setQuitando(false)}>Cancelar</Boton>
        </Dialogo>
      )}
    </section>
  );
}

export function Precios({ onVolver }: { onVolver: () => void }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-2">
        <Boton variante="secundario" onClick={onVolver}>Volver</Boton>
        <Titulo>Precios</Titulo>
        <p className="text-tenue">Precio online; en tienda puede cambiar.</p>
      </div>
      <Buscador />
      <Importar />
    </div>
  );
}
