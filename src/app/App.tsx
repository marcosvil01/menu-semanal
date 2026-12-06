import { useState } from "react";

const DESTINOS = ["Semana", "Compra", "Más"] as const;
type Destino = (typeof DESTINOS)[number];

export function App() {
  const [destino, setDestino] = useState<Destino>("Semana");
  return (
    <div className="min-h-dvh bg-fondo text-tinta pb-20">
      <main className="p-4">
        <h1 className="text-2xl font-medium">{destino}</h1>
      </main>
      <nav aria-label="Navegación principal" className="fixed inset-x-0 bottom-0 flex bg-superficie">
        {DESTINOS.map((d) => (
          <button
            key={d}
            type="button"
            aria-current={d === destino ? "page" : undefined}
            onClick={() => setDestino(d)}
            className="min-h-14 flex-1 text-tenue aria-[current=page]:font-medium aria-[current=page]:text-acento focus-visible:outline-2 focus-visible:outline-acento"
          >
            {d}
          </button>
        ))}
      </nav>
    </div>
  );
}
