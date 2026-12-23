import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

// Os testes rodam no fuso dos clientes, o de Brasília, em qualquer máquina: o dia trocado
// (data pura lida em UTC) só aparece com fuso negativo, e em UTC o teste passaria por acaso.
process.env.TZ = "America/Sao_Paulo";

export default defineConfig({
  plugins: [react()],
  // No build, quem preenche é o vite.config.ts.
  define: { __FLOWCRM_VINCULO__: JSON.stringify("ensaio"), __FLOWCRM_PUBLICO__: "{}" },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
