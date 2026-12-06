import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { serviceWorker } from "./scripts/vite-sw";

const CSP =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; manifest-src 'self'";

// Solo en producción: en dev, Vite inyecta scripts y estilos en línea que la CSP bloquearía.
const csp: Plugin = {
  name: "csp",
  apply: "build",
  transformIndexHtml: () => [
    { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CSP }, injectTo: "head-prepend" },
  ],
};

export default defineConfig({
  plugins: [react(), tailwindcss(), csp, serviceWorker()],
  worker: { format: "es" },
  optimizeDeps: { exclude: ["highs"] },
  server: { fs: { deny: ["precios-personales.json", "precios-personales.json.bak", ".env", ".env.*", "*.{crt,pem}", "**/.git/**"] } },
  // Archivos en serie: varios optimizadores a la vez se quitan CPU y los tests con límite de tiempo fallan sin motivo.
  test: { include: ["tests/**/*.test.{ts,tsx}"], exclude: ["tests/e2e/**", "node_modules/**"], fileParallelism: false, globals: true /* Testing Library limpia el DOM entre tests */ },
});
