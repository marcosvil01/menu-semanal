/** Elección entre pocas opciones, con aspecto de botones: radios de verdad (flechas, un solo grupo), `nombre` es el nombre accesible del grupo. */
export function Segmentado<T extends string>({ nombre, grupo, opciones, valor, onCambio }: {
  nombre: string; grupo: string; opciones: readonly (readonly [T, string])[]; valor: T; onCambio: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={nombre} className="flex gap-1">
      {opciones.map(([id, texto]) => (
        <label key={id} className="flex">
          <input type="radio" name={grupo} checked={valor === id} onChange={() => onCambio(id)} className="peer sr-only" />
          <span className="flex min-h-11 min-w-11 items-center justify-center rounded-full border border-tenue px-3 text-sm peer-checked:border-acento peer-checked:bg-acento peer-checked:text-acento-tinta peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-acento">
            {texto}
          </span>
        </label>
      ))}
    </div>
  );
}
