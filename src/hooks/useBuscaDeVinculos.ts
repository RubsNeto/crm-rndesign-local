import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";

/**
 * Busca de contato e empresa para os campos do formulário de negócio.
 *
 * A busca é no servidor porque a org pode ter mais que as 1.000 linhas que cabem numa
 * leitura. Até 20 resultados; com o texto vazio, os mais recentes.
 */

export interface OpcaoDeVinculo {
  id: string;
  nome: string;
  detalhe?: string | null;
  company_id?: string | null;
  /** A empresa do contato, para o formulário preencher a empresa vazia sem outra consulta. */
  empresa?: { id: string; nome: string } | null;
}

type LinhaDeContato = {
  id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  whatsapp_phone: string | null;
  company_id: string | null;
  company: { id: string; name: string } | null;
};

/** Prefixos das chaves: quem cria contato ou empresa invalida a busca por eles. */
export const CHAVE_BUSCA_DE_CONTATOS = "busca-de-contatos";
export const CHAVE_BUSCA_DE_EMPRESAS = "busca-de-empresas";
export const LIMITE_DA_BUSCA = 20;

// Texto longo não acha nada a mais e só pesa na URL.
const TAMANHO_MAXIMO = 80;
// Cada palavra vira um filtro; mais que isso não ajuda a achar.
const MAXIMO_DE_PALAVRAS = 5;

/**
 * O texto vira filtro seguro do PostgREST. Vírgula e parênteses montam o
 * `.or(...)`, `*` é o curinga, aspas e barra mudam a leitura do valor: saem
 * (viram espaço). `%` e `_` são curingas do LIKE: ficam, escapados, para achar
 * o caractere de verdade (como em "joao_silva@").
 */
export function textoDaBusca(texto: string): string {
  return texto
    .replace(/[,()*"\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, TAMANHO_MAXIMO)
    .trim()
    .replace(/[%_]/g, (c) => `\\${c}`);
}

/** As palavras do texto já seguro. Cada uma precisa aparecer em algum campo. */
export function palavrasDaBusca(texto: string): string[] {
  const seguro = textoDaBusca(texto);
  return seguro ? seguro.split(" ").slice(0, MAXIMO_DE_PALAVRAS) : [];
}

/**
 * Reaproveita a lista anterior enquanto a nova chega, para o campo não piscar,
 * mas só na mesma org: a lista de outra org não pode aparecer nem por um instante.
 */
function listaAnteriorDaMesmaOrg(orgId: string | null) {
  return (anterior: OpcaoDeVinculo[] | undefined, consulta?: { queryKey: readonly unknown[] }) =>
    consulta && consulta.queryKey[1] === orgId ? anterior : undefined;
}

/**
 * Contatos por nome, sobrenome, e-mail, telefone (com ou sem máscara) e empresa, sem diferença de
 * acento. A busca é a mesma da tela de Contatos (`buscar_contatos`), que já deixa de fora o
 * contato absorvido por um merge: ele não pode ganhar negócio novo.
 */
export function useBuscaDeContatos(
  texto: string,
  { comEmail = false, limite = LIMITE_DA_BUSCA }: { comEmail?: boolean; limite?: number } = {},
): UseQueryResult<OpcaoDeVinculo[]> {
  const orgId = useOrgId();
  const busca = texto.replace(/\s+/g, " ").trim().slice(0, TAMANHO_MAXIMO);
  return useQuery({
    queryKey: [CHAVE_BUSCA_DE_CONTATOS, orgId, busca, comEmail, limite],
    enabled: !!orgId,
    refetchOnMount: true,
    placeholderData: listaAnteriorDaMesmaOrg(orgId),
    queryFn: async (): Promise<OpcaoDeVinculo[]> => {
      const q = supabase
        .rpc("buscar_contatos", { ...(busca ? { p_busca: busca } : {}), ...(comEmail ? { p_com_email: true } : {}) })
        // `created_at` entra por causa da ordem: numa função do banco, a API só ordena pelo que foi pedido.
        .select("id, first_name, last_name, email, phone, whatsapp_phone, company_id, created_at, company:companies(id, name)");
      const ordenada = busca
        ? q.order("first_name", { ascending: true })
        : q.order("created_at", { ascending: false });
      const { data, error } = await ordenada.limit(limite);
      if (error) throw error;
      return ((data ?? []) as unknown as LinhaDeContato[]).map((c) => ({
        id: c.id,
        nome: [c.first_name, c.last_name].filter(Boolean).join(" "),
        detalhe: c.email ?? c.phone ?? c.whatsapp_phone ?? null,
        company_id: c.company_id ?? null,
        empresa: c.company ? { id: c.company.id, nome: c.company.name } : null,
      }));
    },
  });
}

export function useBuscaDeEmpresas(texto: string): UseQueryResult<OpcaoDeVinculo[]> {
  const orgId = useOrgId();
  const busca = textoDaBusca(texto);
  return useQuery({
    queryKey: [CHAVE_BUSCA_DE_EMPRESAS, orgId, busca],
    enabled: !!orgId,
    refetchOnMount: true,
    placeholderData: listaAnteriorDaMesmaOrg(orgId),
    queryFn: async (): Promise<OpcaoDeVinculo[]> => {
      let q = supabase.from("companies").select("id, name, domain").eq("org_id", orgId!);
      for (const p of palavrasDaBusca(texto)) q = q.ilike("name", `%${p}%`);
      const ordenada = busca
        ? q.order("name", { ascending: true })
        : q.order("created_at", { ascending: false });
      const { data, error } = await ordenada.limit(LIMITE_DA_BUSCA);
      if (error) throw error;
      return (data ?? []).map((e) => ({ id: e.id, nome: e.name, detalhe: e.domain ?? null }));
    },
  });
}
