import type { InputHTMLAttributes } from 'react';

/** Casilla o radio con la etiqueta dentro: toda la fila es zona táctil. `nota` va fuera de la etiqueta para no cambiar el nombre accesible. */
export function Opcion({ etiqueta, nota, ...props }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; nota?: string }) {
  return (
    <div className="flex items-center gap-2">
      <label className="flex min-h-11 items-center gap-2">
        <input {...props} className="size-5 accent-acento focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento" />
        <span>{etiqueta}</span>
      </label>
      {nota && <span className="text-sm text-tenue">{nota}</span>}
    </div>
  );
}
