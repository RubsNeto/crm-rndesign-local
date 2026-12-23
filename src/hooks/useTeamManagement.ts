import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { AppRole, CrmRole, Profile } from "@/types/auth";
import type { PapelDaEquipe } from "@/components/settings/usuarios/papeis";
import { resumoDaCarteira, type Carteira } from "@/components/settings/usuarios/carteira";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import { textoDoErro } from "@/lib/erroNaTela";
import { reler } from "@/lib/releitura";

/** O contrato da function `equipe` (supabase/functions/equipe/nucleo.ts). */
export type PedidoEquipe =
  | { acao: "aprovar" | "rejeitar" | "reativar"; user_id: string }
  /** `herdeiro`: quem fica com os clientes; null deixa sem responsável; ausente, ficam no nome de quem sai. */
  | { acao: "desativar"; user_id: string; herdeiro?: string | null }
  | { acao: "repassar"; user_id: string; herdeiro: string | null }
  | { acao: "trocar_papel"; user_id: string; papel: PapelDaEquipe }
  | { acao: "gerente"; user_id: string; gerente_id: string | null }
  | { acao: "rodizio"; user_id: string; participa: boolean }
  | { acao: "canais"; user_id: string; canais: string[] }
  | { acao: "convidar"; email: string; papel: PapelDaEquipe; gerente_id: string | null; nome?: string; senha_inicial?: string }
  | { acao: "cancelar_convite"; convite_id: string };

export interface RespostaEquipe {
  /** O id do convite criado: é o segredo do link. */
  convite?: string;
  /** O que mudou de responsável. */
  carteira?: Partial<Carteira> | null;
}

/**
 * Mudanças na equipe passam pela function `equipe`: ela confere se quem pede é
 * admin ativo da mesma empresa e bloqueia (ou libera) o login junto. Gravar
 * direto em profiles/user_roles deixava a pessoa desativada logada.
 */
export async function chamarEquipe(corpo: PedidoEquipe, padrao: string): Promise<RespostaEquipe> {
  const { data, error } = await supabase.functions.invoke("equipe", { body: corpo });
  if (error) throw await erroDeFunction(error, padrao);
  if (data && typeof data === "object" && "error" in data && typeof data.error === "string") {
    throw new Error(data.error);
  }
  return (data as RespostaEquipe | null) ?? {};
}

export interface TeamMember extends Profile {
  role: AppRole | null;
}

/** Uma ação da equipe: chama a function, avisa e recarrega a lista. */
function useAcao<T>({ pedido, padrao, feito, depois }: {
  pedido: (arg: T) => PedidoEquipe;
  /** O aviso quando a function falha sem dizer por quê. */
  padrao: string;
  feito: (r: RespostaEquipe, arg: T) => string | null;
  depois?: (qc: QueryClient) => Promise<unknown>;
}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (arg: T) => chamarEquipe(pedido(arg), padrao),
    onSuccess: (r, arg) => {
      const aviso = feito(r, arg);
      if (aviso) toast.success(aviso);
      return Promise.all([reler(qc, [["team-members"], ["org-members"]]), depois?.(qc)]);
    },
    onError: (e: Error) => toast.error(textoDoErro(e, `${padrao} Tente de novo.`)),
  });
}

/** Trocar de responsável mexe em contatos, negócios, conversas, agenda e painel: recarrega o que estiver aberto. */
const recarregarTudo = (qc: QueryClient) => qc.invalidateQueries();
const recarregarConvites = (qc: QueryClient) => reler(qc, [["convites"]]);

export function useTeamManagement() {
  const { user } = useAuth();
  const orgId = useOrgId();

  const membersQuery = useQuery({
    queryKey: ["team-members", orgId],
    enabled: !!orgId,
    queryFn: async (): Promise<TeamMember[]> => {
      const { data: profiles, error } = await supabase
        .from("profiles").select("*").eq("org_id", orgId!).order("created_at", { ascending: false });
      if (error) throw error;
      // Sem os papéis, o administrador apareceria como membro.
      const { data: roles, error: erroDosPapeis } = await supabase.from("user_roles").select("user_id, role");
      if (erroDosPapeis) throw erroDosPapeis;
      // Com dois papéis gravados, vale o de administrador, como na entrada.
      const map = new Map<string, AppRole>();
      for (const r of roles ?? []) if (map.get(r.user_id) !== "admin") map.set(r.user_id, r.role as AppRole);
      return (profiles ?? []).map((p) => ({ ...(p as Profile), role: map.get(p.id) ?? null }));
    },
  });

  const approveMember = useAcao<string>({
    pedido: (user_id) => ({ acao: "aprovar", user_id }),
    padrao: "Não foi possível aprovar.",
    feito: () => "Pessoa aprovada",
    // Quem tinha um convite aberto entra com o papel dele, e o convite se encerra.
    depois: recarregarConvites,
  });

  const rejectMember = useAcao<string>({
    // O servidor desativa e bloqueia o login (não apaga a conta).
    pedido: (user_id) => ({ acao: "rejeitar", user_id }),
    padrao: "Não foi possível rejeitar.",
    feito: () => "Cadastro rejeitado",
  });

  const changeRole = useAcao<{ userId: string; papel: PapelDaEquipe }>({
    // A regra do único administrador fica no servidor, que vê todos os admins da empresa.
    pedido: ({ userId, papel }) => ({ acao: "trocar_papel", user_id: userId, papel }),
    padrao: "Não foi possível trocar o papel.",
    feito: () => "Papel atualizado",
    // Quem deixa de administrar perde os convites que ninguém usou.
    depois: recarregarConvites,
  });

  const setManager = useAcao<{ userId: string; gerenteId: string | null }>({
    pedido: ({ userId, gerenteId }) => ({ acao: "gerente", user_id: userId, gerente_id: gerenteId }),
    padrao: "Não foi possível trocar o gerente.",
    feito: () => "Gerente atualizado",
  });

  const setRodizio = useAcao<{ userId: string; participa: boolean }>({
    pedido: ({ userId, participa }) => ({ acao: "rodizio", user_id: userId, participa }),
    padrao: "Não foi possível mudar o rodízio.",
    feito: (_r, { participa }) => (participa ? "Agora recebe clientes do rodízio" : "Não recebe mais clientes do rodízio"),
  });

  const deactivateMember = useAcao<{ userId: string; herdeiro?: string | null }>({
    pedido: ({ userId, herdeiro }) => {
      // O servidor também recusa; aqui só poupa a ida e volta.
      if (userId === user?.id) throw new Error("Você não pode desativar sua própria conta.");
      return { acao: "desativar", user_id: userId, ...(herdeiro === undefined ? {} : { herdeiro }) };
    },
    padrao: "Não foi possível desativar.",
    feito: (r) => {
      const passou = r.carteira ? resumoDaCarteira(r.carteira) : "";
      return passou ? `Pessoa desativada. Mudou de responsável: ${passou}.` : "Pessoa desativada";
    },
    depois: recarregarTudo,
  });

  const passarClientes = useAcao<{ userId: string; herdeiro: string | null }>({
    pedido: ({ userId, herdeiro }) => ({ acao: "repassar", user_id: userId, herdeiro }),
    padrao: "Não foi possível passar os clientes.",
    feito: (r) => {
      const passou = r.carteira ? resumoDaCarteira(r.carteira) : "";
      return passou ? `Mudou de responsável: ${passou}.` : "Não havia nada no nome dessa pessoa.";
    },
    depois: recarregarTudo,
  });

  const reactivateMember = useAcao<string>({
    pedido: (user_id) => ({ acao: "reativar", user_id }),
    padrao: "Não foi possível reativar.",
    feito: () => "Pessoa reativada",
  });

  // Canais que a pessoa atende. Array vazio = sem restrição (atende todos).
  const setAssignedChannels = useAcao<{ userId: string; channels: string[] }>({
    pedido: ({ userId, channels }) => ({ acao: "canais", user_id: userId, canais: channels }),
    padrao: "Não foi possível salvar os canais.",
    feito: () => "Canais atualizados",
  });

  // Sem aviso de sucesso: a janela mostra o link e a lista mostra o convite.
  const convidar = useAcao<{ email: string; papel: PapelDaEquipe; gerenteId: string | null }>({
    pedido: ({ email, papel, gerenteId }) => ({ acao: "convidar", email, papel, gerente_id: gerenteId }),
    padrao: "Não foi possível criar o convite.",
    feito: () => null,
    depois: recarregarConvites,
  });

  const cancelarConvite = useAcao<string>({
    pedido: (convite_id) => ({ acao: "cancelar_convite", convite_id }),
    padrao: "Não foi possível cancelar o convite.",
    feito: () => "Convite cancelado",
    depois: recarregarConvites,
  });

  return {
    members: membersQuery.data ?? [],
    isLoading: membersQuery.isLoading,
    isError: membersQuery.isError,
    isFetching: membersQuery.isFetching,
    refetch: membersQuery.refetch,
    approveMember, rejectMember, changeRole, setManager, setRodizio, deactivateMember, reactivateMember,
    passarClientes, setAssignedChannels, convidar, cancelarConvite,
  };
}

export interface Convite {
  id: string;
  email: string;
  papel: AppRole;
  crm_role: CrmRole | null;
  manager_id: string | null;
  convidado_por: string | null;
  expira_em: string;
}

/** Os convites que ninguém aceitou ainda, inclusive os vencidos (só o administrador lê). */
export function useConvites() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["convites", orgId],
    enabled: !!orgId,
    queryFn: async (): Promise<Convite[]> => {
      const { data, error } = await supabase
        .from("convites")
        .select("id, email, papel, crm_role, manager_id, convidado_por, expira_em")
        .eq("org_id", orgId!)
        .is("aceito_em", null)
        .is("cancelado_em", null)
        .order("criado_em", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Convite[];
    },
  });
}

/** O que está no nome de alguém, para perguntar quem fica antes de a pessoa sair. */
export function useCarteiraDe(userId: string | null) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["carteira-de", orgId, userId],
    enabled: !!orgId && !!userId,
    // Sempre a contagem de agora: é ela que decide a pergunta.
    staleTime: 0,
    gcTime: 0,
    queryFn: async (): Promise<Carteira> => {
      const contar = { count: "exact", head: true } as const;
      const consultas = await Promise.all([
        supabase.from("contacts").select("id", contar).eq("org_id", orgId!).eq("owner_id", userId!).is("merged_into_id", null),
        supabase.from("deals").select("id", contar).eq("org_id", orgId!).eq("owner_id", userId!).eq("status", "open"),
        supabase.from("conversations").select("id", contar).eq("org_id", orgId!).eq("assigned_to", userId!),
        supabase.from("activities").select("id", contar).eq("org_id", orgId!).eq("user_id", userId!)
          .eq("type", "task").is("completed_at", null),
      ]);
      const falhou = consultas.find((c) => c.error);
      if (falhou?.error) throw falhou.error;
      const [contatos, negocios, conversas, tarefas] = consultas.map((c) => c.count ?? 0);
      return { contatos, negocios, conversas, tarefas };
    },
  });
}
