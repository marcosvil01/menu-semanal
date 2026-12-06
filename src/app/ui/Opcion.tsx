import type { InputHTMLAttributes } from 'react';

/** Casilla o radio con la etiqueta dentro: toda la fila es zona táctil. */
export function Opcion({ etiqueta, ...props }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string }) {
  return (
    <label className="flex min-h-11 items-center gap-2">
      <input {...props} className="size-5 accent-acento focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento" />
      <span>{etiqueta}</span>
    </label>
  );
}
