import { enderecoDoServidor } from "./enderecoDaFunction";

/**
 * O que o servidor decidiu ao entregar a página (servidor/entrada.mjs): "nova" é a cópia que ainda não tem
 * dono, "normal" é a que tem, e "bloqueado" é a página que ele não chegou a liberar. O modelo nem abre o app.
 */
export type Instalacao = "nova" | "normal" | "bloqueado";

export function instalacao(): Instalacao {
  const valor = document.documentElement.dataset.instalacao;
  // Nos testes não há servidor, e o app é o de uma instalação com dono.
  if (valor === undefined) return "normal";
  return valor === "nova" || valor === "normal" ? valor : "bloqueado";
}

export const previaLocal = import.meta.env.DEV
  && enderecoDoServidor() === "http://127.0.0.1:57421"
  && typeof window !== "undefined"
  && ["localhost", "127.0.0.1"].includes(window.location.hostname);
