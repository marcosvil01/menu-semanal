import { Component, type ErrorInfo, type ReactNode } from "react";
import { recargarDesdeFallo } from "../sw-registro";
import { FranjaVersion } from "./FranjaVersion";
import { Boton } from "./Boton";

/**
 * Último recurso: si algo lanza al pintar, en vez de una pantalla en blanco se ofrece recargar y la franja de versión nueva
 * sigue disponible (publicar un arreglo llega al usuario aunque la versión que tiene esté rota).
 */
export class ErrorBoundary extends Component<{ children: ReactNode; recargar?: () => void }, { fallo: boolean }> {
  state = { fallo: false };
  static getDerivedStateFromError() { return { fallo: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error(error, info.componentStack); }
  render() {
    if (!this.state.fallo) return this.props.children;
    return (
      <>
        <div className="flex flex-col items-start gap-3 p-4">
          <p role="alert">Algo ha fallado.</p>
          <Boton onClick={this.props.recargar ?? (() => void recargarDesdeFallo())}>Recargar página</Boton>
        </div>
        <FranjaVersion />
      </>
    );
  }
}
