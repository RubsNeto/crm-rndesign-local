// A function age com a chave do servidor, que vê tudo. Antes de mandar uma
// mensagem, ligar ou gravar a pedido de alguém, ela confere com o LOGIN DA
// PESSOA se o cliente, a conversa ou o negócio está na carteira dela. Quem
// decide é a política `carteira` do banco (20261221201000): aqui não há regra
// repetida. Sem Deno no topo: o vitest testa em src/lib/carteira.test.ts.

import { ambiente } from "./ambiente.ts";
import type { UsuarioAtivo } from "./usuario.ts";

export type TabelaDaCarteira = "contacts" | "deals" | "conversations" | "appointments" | "calls";

export const FORA_DA_CARTEIRA: Record<TabelaDaCarteira, string> = {
  contacts: "Esse contato está com outra pessoa da equipe.",
  deals: "Esse negócio está com outra pessoa da equipe.",
  conversations: "Essa conversa está com outra pessoa da equipe.",
  appointments: "Essa reunião está com outra pessoa da equipe.",
  calls: "Essa ligação está com outra pessoa da equipe.",
};

const TEMPO_MS = 8000;

export interface AmbienteDaCarteira {
  url: string;
  chavePublica: string;
  buscar: typeof fetch;
}

const daFunction = (): AmbienteDaCarteira => ({
  url: ambiente("SUPABASE_URL") ?? "", chavePublica: ambiente("SUPABASE_ANON_KEY") ?? "", buscar: fetch,
});

/**
 * A pessoa enxerga esta linha? Administrador vê tudo e não gasta a consulta.
 * Lança se o banco não respondeu: na dúvida a ação não acontece.
 */
export async function enxerga(
  req: Request,
  pessoa: Pick<UsuarioAtivo, "ehAdmin">,
  tabela: TabelaDaCarteira,
  id: string,
  { url, chavePublica, buscar }: AmbienteDaCarteira = daFunction(),
): Promise<boolean> {
  if (pessoa.ehAdmin) return true;
  const resposta = await buscar(
    `${url}/rest/v1/${tabela}?select=id&limit=1&id=eq.${encodeURIComponent(id)}`,
    {
      headers: { apikey: chavePublica, Authorization: req.headers.get("Authorization") ?? "" },
      signal: AbortSignal.timeout(TEMPO_MS),
    },
  );
  if (!resposta.ok) throw new Error(`não conferiu a carteira (${tabela}, HTTP ${resposta.status})`);
  const linhas: unknown = await resposta.json();
  return Array.isArray(linhas) && linhas.length > 0;
}
