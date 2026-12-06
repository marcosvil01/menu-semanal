import type { ButtonHTMLAttributes } from 'react';

const VARIANTE = {
  principal: 'bg-acento text-acento-tinta',
  secundario: 'bg-superficie text-tinta',
};

export function Boton({ variante = 'principal', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: keyof typeof VARIANTE }) {
  return (
    <button
      type="button"
      {...props}
      className={`min-h-11 rounded-full px-5 font-medium transition-transform hover:-translate-y-px active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento ${VARIANTE[variante]} ${className}`}
    />
  );
}
