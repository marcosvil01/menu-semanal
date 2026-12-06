import { useId, type InputHTMLAttributes } from 'react';

/** Etiqueta + entrada; el error y la ayuda quedan asociados con aria-describedby. La ayuda va entre la etiqueta y el campo, o debajo con `ayudaAbajo` (para ejemplos de lo que se escribe). */
export function Campo({ etiqueta, error, ayuda, ayudaAbajo = false, ...props }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; error?: string; ayuda?: string; ayudaAbajo?: boolean }) {
  const id = useId();
  const textoAyuda = ayuda && <p id={`${id}-ayuda`} className="text-sm text-tenue">{ayuda}</p>;
  const describedby = [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">{etiqueta}</label>
      {!ayudaAbajo && textoAyuda}
      <input
        {...props}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedby}
        className="min-h-11 rounded-xl border border-tenue bg-superficie px-3 text-tinta focus-visible:outline-2 focus-visible:outline-acento aria-invalid:outline-2 aria-invalid:outline-peligro"
      />
      {ayudaAbajo && textoAyuda}
      {error && <p id={`${id}-error`} role="alert" className="text-sm text-peligro">{error}</p>}
    </div>
  );
}
