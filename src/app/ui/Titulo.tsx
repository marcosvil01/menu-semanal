import { useEffect, useRef, type ReactNode } from 'react';

/** Título (h1) de una pantalla que cuelga de otra: coge el foco al aparecer, para que teclado y lector de pantalla sepan dónde están. Enfocable por código, no por el tabulador. */
export function Titulo({ children }: { children: ReactNode }) {
  const h1 = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h1.current?.focus(); }, []);
  return <h1 ref={h1} tabIndex={-1} className="text-2xl font-medium outline-none">{children}</h1>;
}
