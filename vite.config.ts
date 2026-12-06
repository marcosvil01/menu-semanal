import { defineConfig } from "vitest/config";

export default defineConfig({
  // Archivos en serie: varios optimizadores a la vez se quitan CPU y los tests con límite de tiempo fallan sin motivo.
  test: { include: ["tests/**/*.test.ts"], fileParallelism: false },
});
