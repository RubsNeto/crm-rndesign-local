import { lerConvite, type ConviteLido } from "../../supabase/functions/_shared/convite";
import { supabase } from "@/integrations/supabase/client";

/**
 * O convite da equipe que a pessoa abriu (/auth?convite=<id>). O id é um segredo: sai do
 * endereço assim que é lido, para não ficar no histórico nem em quem mede as páginas, e
 * vale nesta aba até a conta entrar (recarregar a página não o perde).
 */
const CHAVE = "flowcrm:convite";
let naMemoria: string | null = null;

export function conviteDoLink(): string | null {
  const url = new URL(window.location.href);
  const doLink = url.searchParams.get("convite")?.trim().slice(0, 64);
  if (doLink) {
    naMemoria = doLink;
    try {
      sessionStorage.setItem(CHAVE, doLink);
    } catch {
      // Sem armazenamento (navegação restrita): vale até recarregar.
    }
    url.searchParams.delete("convite");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }
  try {
    return sessionStorage.getItem(CHAVE) ?? naMemoria;
  } catch {
    return naMemoria;
  }
}

export function esquecerConvite() {
  naMemoria = null;
  try {
    sessionStorage.removeItem(CHAVE);
  } catch {
    // Nada guardado.
  }
}

/** O que o link diz: o convite aberto, ou por que não vale mais. `inexistente`: o link está errado. */
export type LeituraDoConvite = (ConviteLido & { situacao: "aberto" }) | { situacao: "aceito" | "cancelado" | "vencido" | "inexistente" };

export async function lerConviteDoServidor(convite: string): Promise<LeituraDoConvite> {
  const { data, error } = await supabase.functions.invoke("validate-signup", { body: { convite } });
  if (error) throw error;
  const dado = (data as { convite?: { situacao?: unknown } | null } | null)?.convite;
  const aberto = lerConvite(dado);
  if (aberto?.situacao === "aberto") return { ...aberto, situacao: "aberto" };
  const situacao = dado?.situacao;
  return { situacao: situacao === "aceito" || situacao === "cancelado" || situacao === "vencido" ? situacao : "inexistente" };
}
