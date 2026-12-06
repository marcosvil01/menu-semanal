/** Interruptor con nombre accesible; el estado se ve con el color y la marca, no solo con el color. */
export function Interruptor({ nombre, activo, onCambio }: { nombre: string; activo: boolean; onCambio: (v: boolean) => void }) {
  return (
    <label className="inline-flex">
      <input
        type="checkbox"
        role="switch"
        aria-label={nombre}
        checked={activo}
        onChange={(e) => onCambio(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="grid size-11 place-items-center rounded-full border border-tenue bg-superficie text-transparent peer-checked:border-acento peer-checked:bg-acento peer-checked:text-acento-tinta peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-acento"
      >
        ✓
      </span>
    </label>
  );
}
