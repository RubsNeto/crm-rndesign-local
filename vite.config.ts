// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { createHash } from "node:crypto";
import { loadEnv, type ConfigEnv, type PluginOption } from "vite";
import { CANAL } from "./supabase/functions/_shared/marca";

const hospedagem = defineConfig({
  vite: {
    css: { transformer: "postcss" },
    // Os navegadores que o Vite 5 atendia. O padrão do Vite 8 pede Safari 16.4.
    build: { target: ["es2020", "edge88", "firefox78", "chrome87", "safari14"] },
  },
  plugins: [
    {
      name: "flowcrm-vinculo",
      config(_config, { mode }) {
        const ambiente = loadEnv(mode, process.cwd(), "VITE_SUPABASE_");
        // No servidor da prévia o plugin do Lovable reescreve import.meta.env.
        // O vínculo precisa dos três valores públicos usados pelo navegador.
        const publico = {
          VITE_SUPABASE_URL: ambiente["VITE_SUPABASE_URL"],
          VITE_SUPABASE_PROJECT_ID: ambiente["VITE_SUPABASE_PROJECT_ID"],
          VITE_SUPABASE_PUBLISHABLE_KEY: ambiente["VITE_SUPABASE_PUBLISHABLE_KEY"],
        };
        const valores = [CANAL, publico.VITE_SUPABASE_URL, publico.VITE_SUPABASE_PROJECT_ID, publico.VITE_SUPABASE_PUBLISHABLE_KEY];
        return {
          define: {
            __FLOWCRM_PUBLICO__: JSON.stringify(publico),
            __FLOWCRM_VINCULO__: JSON.stringify(createHash("sha256").update(JSON.stringify(valores)).digest("hex")),
          },
        };
      },
    },
  ],
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});

// O projeto mantém o Tailwind 3 no PostCSS.
// Não processar o mesmo CSS uma segunda vez com o Tailwind 4 do provedor.
function manterPlugin(plugin: PluginOption): PluginOption {
  if (Array.isArray(plugin)) return plugin.map(manterPlugin);
  if (plugin && "name" in plugin && plugin.name.startsWith("@tailwindcss/vite:")) return false;
  return plugin;
}

export default async function configurar(env: ConfigEnv) {
  const config = await hospedagem(env);
  return { ...config, plugins: config.plugins?.map(manterPlugin) };
}
