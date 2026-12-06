import "@fontsource-variable/host-grotesk";
import "./estilos.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { pedirPersistencia } from "./persistencia";
import { activarSW } from "./sw-registro";

createRoot(document.getElementById("raiz")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
activarSW();
pedirPersistencia();
