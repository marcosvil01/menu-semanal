import { useId, type InputHTMLAttributes } from 'react';

/** Etiqueta + entrada; el error y la ayuda quedan asociados con aria-describedby. */
export function Campo({ etiqueta, error, ayuda, ...props }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; error?: string; ayuda?: string }) {
  const id = useId();
  const describedby = [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">{etiqueta}</label>
      {ayuda && <p id={`${id}-ayuda`} className="text-sm text-tenue">{ayuda}</p>}
      <input
        {...props}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedby}
        className="min-h-11 rounded-xl border border-tenue bg-superficie px-3 text-tinta focus-visible:outline-2 focus-visible:outline-acento aria-invalid:outline-2 aria-invalid:outline-peligro"
      />
      {error && <p id={`${id}-error`} role="alert" className="text-sm text-peligro">{error}</p>}
    </div>
  );
}
