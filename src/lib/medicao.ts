import { TELEMETRIA } from "../../servidor/telemetria.mjs";
import { instalacao } from "./instalacao";
import { informarBackend } from "./via";

/**
 * A primeira conta acabou de virar a dona do CRM. O servidor só diria isso na próxima abertura da página, e
 * sem isto a primeira visita ficaria fora da medição de uso. Na edição do SUBIDO, que não mede, só a
 * instalação passa a ser a de todo dia.
 */
export function ganhouDono(): void {
  if (instalacao() !== "nova") return;
  document.documentElement.dataset.instalacao = "normal";
  if (!TELEMETRIA || import.meta.env.VITE_FLOWCRM_SELF_HOSTED === "true") return;
  // Só assim o navegador executa um script que chega como texto.
  document.head.append(document.createRange().createContextualFragment(TELEMETRIA));
  informarBackend();
}
