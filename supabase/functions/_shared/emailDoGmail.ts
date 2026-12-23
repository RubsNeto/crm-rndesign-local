// O que vem do Gmail antes de virar uma linha de `emails`. Puro, sem Deno: o envio
// (_shared/email.ts) e a sincronização (gmail-sync) usam o mesmo código.
import { decodeBase64Url } from "./google.ts";
import { textoEmHtml } from "./html.ts";

export interface ParteDoGmail {
  mimeType?: string;
  body?: { data?: string };
  parts?: ParteDoGmail[];
}

/**
 * O id da linha em `emails` sai do id da mensagem no Gmail: o e-mail que o CRM enviou e o mesmo
 * e-mail lido na sincronização são uma linha só (ATE-29). O id do Gmail só vale dentro de uma
 * caixa, por isso o endereço dela entra na conta.
 */
export async function idDoEmailDoGmail(orgId: string, caixa: string, mensagemId: string): Promise<string> {
  const texto = new TextEncoder().encode(`gmail:${orgId}:${caixa.trim().toLowerCase()}:${mensagemId}`);
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", texto)).slice(0, 16);
  // Formato de uuid (versão 8, a dos ids calculados).
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Os endereços de um cabeçalho ("Ana <ana@x.com>, bia@x.com"), em minúscula. */
export function enderecosDoCabecalho(bruto: string): string[] {
  const achados = bruto.toLowerCase().match(/[^\s<>,;:"()]+@[^\s<>,;:"()]+/g) ?? [];
  return [...new Set(achados)];
}

/** A data do cabeçalho; torta ou ausente, a hora em que o Gmail recebeu. */
export function dataDaMensagem(cabecalho: string, recebidaEm: unknown): string {
  const data = new Date(cabecalho);
  if (!Number.isNaN(data.getTime())) return data.toISOString();
  const ms = Number(recebidaEm);
  return new Date(Number.isFinite(ms) && ms > 0 ? ms : Date.now()).toISOString();
}

/** O corpo em HTML. O e-mail em texto puro ganha as quebras de linha, que o HTML ignoraria. */
export function corpoDaMensagem(parte: ParteDoGmail): string {
  if (parte.mimeType === "text/html" && parte.body?.data) return decodeBase64Url(parte.body.data);
  if (parte.mimeType === "text/plain" && parte.body?.data) return textoEmHtml(decodeBase64Url(parte.body.data).trim());
  for (const filha of parte.parts ?? []) {
    const corpo = corpoDaMensagem(filha);
    if (corpo) return corpo;
  }
  return "";
}
