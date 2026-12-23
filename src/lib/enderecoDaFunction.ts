/**
 * O endereço público de uma function, para a pessoa colar em outro sistema (Meta, n8n, ERP, Google).
 *
 * No projeto que nasce no Lovable, o endereço do banco vem como "https://c--<id>-prod.lovable.cloud".
 * Ele já recusou (403) programa que chamou sem ser navegador, e o My Dashboard só aceita o endereço
 * direto do projeto. As functions respondem nele também, e é o que elas mesmas usam.
 */
export function enderecoDoServidor(
  url: string | undefined = import.meta.env.VITE_SUPABASE_URL,
  projeto: string | undefined = import.meta.env.VITE_SUPABASE_PROJECT_ID,
): string {
  const base = (url ?? "").trim().replace(/\/+$/, "");
  const ref = (projeto ?? "").trim();
  return /^https:\/\/[^/]+\.lovable\.cloud$/i.test(base) && /^[a-z0-9]{20}$/.test(ref) ? `https://${ref}.supabase.co` : base;
}

export const enderecoDaFunction = (nome: string): string => `${enderecoDoServidor()}/functions/v1/${nome}`;
