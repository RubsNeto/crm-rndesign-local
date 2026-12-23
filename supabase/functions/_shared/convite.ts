// Convite da equipe, sem Deno e sem import remoto (o vitest testa em
// src/lib/cadastro.test.ts). O id do convite é o segredo do link
// (/auth?convite=<id>): vai no cadastro como metadado da conta e só vale junto
// com o e-mail convidado, já confirmado pelo Auth.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O id que veio no link ou no metadado; null se não tiver o formato de um id. */
export function idDoConvite(v: unknown): string | null {
  return typeof v === "string" && UUID.test(v.trim()) ? v.trim().toLowerCase() : null;
}

export type SituacaoDoConvite = "aberto" | "aceito" | "cancelado" | "vencido";

export interface ConviteLido {
  situacao: SituacaoDoConvite;
  email: string;
  empresa: string | null;
  convidou: string | null;
}

const SITUACOES: readonly string[] = ["aberto", "aceito", "cancelado", "vencido"];
const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** A resposta da função `ler_convite` do banco; null quando o convite não existe. */
export function lerConvite(dado: unknown): ConviteLido | null {
  if (!dado || typeof dado !== "object") return null;
  const d = dado as Record<string, unknown>;
  const email = texto(d.email);
  if (!email || typeof d.situacao !== "string" || !SITUACOES.includes(d.situacao)) return null;
  return { situacao: d.situacao as SituacaoDoConvite, email, empresa: texto(d.empresa), convidou: texto(d.convidou) };
}
