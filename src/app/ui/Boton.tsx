import type { ButtonHTMLAttributes } from 'react';

const VARIANTE = {
  principal: 'bg-acento text-acento-tinta',
  secundario: 'bg-superficie text-tinta',
};
// El pequeño lleva borde: sobre una tarjeta que ya es `superficie`, el fondo solo no lo distinguiría.
const TAMANO = {
  normal: 'px-5',
  pequeno: 'border border-tenue px-3 text-sm',
};

export function Boton({ variante = 'principal', tamano = 'normal', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: keyof typeof VARIANTE; tamano?: keyof typeof TAMANO }) {
  return (
    <button
      type="button"
      {...props}
      className={`min-h-11 rounded-full font-medium transition-transform hover:-translate-y-px active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento ${VARIANTE[variante]} ${TAMANO[tamano]} ${className}`}
    />
  );
}
