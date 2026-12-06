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

// El anillo de foco usa el color del acento; sobre un fondo `bg-acento` (la franja de versión) no se vería: `sobreAcento` lo cambia por la tinta del acento.
// Es una prop y no un `className` porque, en el CSS generado, la utilidad del acento y la otra tienen la misma especificidad y gana la que va después.
export function Boton({ variante = 'principal', tamano = 'normal', sobreAcento = false, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: keyof typeof VARIANTE; tamano?: keyof typeof TAMANO; sobreAcento?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`min-h-11 rounded-full font-medium transition-transform hover:-translate-y-px active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 ${sobreAcento ? 'focus-visible:outline-acento-tinta' : 'focus-visible:outline-acento'} ${VARIANTE[variante]} ${TAMANO[tamano]} ${className}`}
    />
  );
}
