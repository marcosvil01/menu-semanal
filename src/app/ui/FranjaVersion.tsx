import { useSyncExternalStore } from "react";
import { hayVersionNueva, recargarConVersionNueva, suscribirVersionNueva } from "../sw-registro";
import { Boton } from "./Boton";

/**
 * Franja fija «Hay una versión nueva. Recargar». El contenedor `role="status"` está siempre montado y se llena solo cuando hay versión nueva,
 * para que los lectores de pantalla lo anuncien. Con navegación va por encima de ella (min-h-14 más la zona segura). No interrumpe nada:
 * si no se pulsa, la app sigue con la versión vieja. Se monta en todos los estados de App (cargando, error, contenido y fallo de render),
 * para que una versión rota nunca deje al usuario sin salida.
 */
export function FranjaVersion({ sobreNav = false }: { sobreNav?: boolean }) {
  const hay = useSyncExternalStore(suscribirVersionNueva, hayVersionNueva);
  const posicion = sobreNav ? "bottom-[calc(3.5rem+env(safe-area-inset-bottom))]" : "bottom-[env(safe-area-inset-bottom)]";
  return (
    <div role="status" className={hay ? `no-imprimir fixed inset-x-0 ${posicion} bg-acento text-acento-tinta pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]` : undefined}>
      {hay && (
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4 py-2">
          <p>Hay una versión nueva.</p>
          <Boton variante="secundario" sobreAcento onClick={recargarConVersionNueva}>Recargar</Boton>
        </div>
      )}
    </div>
  );
}
