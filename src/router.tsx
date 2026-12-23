import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

// A prévia do editor do Lovable ignora src/client.tsx. Ela usa a entrada padrão do TanStack Start,
// que importa este arquivo e depois assumiria o documento inteiro. No navegador, o app abre daqui
// e a entrada padrão não segue adiante.
if (!import.meta.env.SSR) {
  await import("./client");
  await new Promise(() => {});
}

// Só o servidor usa este roteador, para gerar a casca. As rotas do app são do React Router (src/App.tsx).
// O tipo dele exige strictNullChecks, que este projeto não usa.
export function getRouter() {
  return createRouter({ routeTree } as never);
}
