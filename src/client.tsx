import { instalacao } from "./lib/instalacao";
import { lerLinkDoEmail } from "./lib/entrada";

// Entrada do navegador. A padrão do TanStack Start assume o documento inteiro, e um nó posto
// por extensão ou antivírus antes disso deixaria a tela em branco. Aqui o React monta só o
// #root (src/main.tsx), e o HTML sem a decisão do servidor não inicia o app, a sessão nem a coleta.
const aviso = document.getElementById("root")?.firstElementChild as HTMLElement | null | undefined;

if (document.documentElement.dataset.vinculo === __FLOWCRM_VINCULO__ && instalacao() !== "bloqueado") {
  // O app está a caminho. Num download lento, o aviso de 8 segundos (src/routes/__root.tsx)
  // mandaria atualizar a página, e o download recomeçaria do zero.
  aviso?.style.setProperty("animation", "none");
  // Antes do app: o cliente do Supabase apaga o endereço assim que o lê.
  lerLinkDoEmail();
  import("./main").catch((motivo) => {
    console.error(motivo);
    // O trecho que recarrega a página fica no HTML (src/routes/__root.tsx).
    dispatchEvent(new Event("flowcrm:falta"));
  });
} else {
  aviso?.removeAttribute("style");
}
