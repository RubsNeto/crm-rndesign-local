import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { MSG_ARQUIVO_GRANDE_DEMAIS, arquivoGrandeDemais, conferirAnexoDoWhatsapp } from "@/lib/limitesDeArquivo";
import type { Database, Json } from "@/integrations/supabase/types";
import { conversationName } from "@/lib/nomeDaConversa";
import type { VariavelDoModelo } from "@/lib/variaveisDoModelo";

export type FollowupConfig = Database["public"]["Tables"]["followup_configs"]["Row"];
export type FollowupStep = Database["public"]["Tables"]["followup_steps"]["Row"];

/** O que fazer quando o número máximo de tentativas é atingido. O `label` é texto da tela (o mesmo nome da ação de automação); o `value` é o gravado. */
export const ON_LIMIT_OPTIONS = [
  { value: "mark_inactive", label: "Marcar contato como inativo" },
  { value: "notify_agent", label: "Notificar atendente" },
  { value: "both", label: "Marcar como inativo e notificar atendente" },
] as const;

export function useFollowupConfig() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["followup-config", orgId],
    enabled: !!orgId,
    queryFn: async (): Promise<FollowupConfig | null> => {
      const { data, error } = await supabase
        .from("followup_configs")
        .select("*")
        .eq("org_id", orgId!)
        .maybeSingle();
      if (error) throw error;
      return data ?? null;
    },
  });
}

export function useFollowupSteps() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["followup-steps", orgId],
    enabled: !!orgId,
    queryFn: async (): Promise<FollowupStep[]> => {
      const { data, error } = await supabase
        .from("followup_steps")
        .select("*")
        .eq("org_id", orgId!)
        // A mesma ordem do envio: duas etapas podem ter o mesmo número.
        .order("order")
        .order("created_at")
        .order("id");
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Execução da régua numa conversa, com o contato resolvido para exibição. */
export type FollowupExecution = Database["public"]["Tables"]["followup_executions"]["Row"] & {
  conversation: Parameters<typeof conversationName>[0] | null;
};

/**
 * Execuções do follow-up da organização: primeiro as que ainda têm mensagem para sair, da mais
 * próxima para a mais distante, e depois as que acabaram.
 *
 * Alimenta a tela de USO (/followup) — o que a régua está fazendo agora —
 * separada da configuração (Configurações > Automações > Cadências), que define mensagens e
 * parâmetros. Limite de 100: a tela é um painel de acompanhamento, não um
 * histórico completo.
 */
export function useFollowupExecutions() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["followup-executions", orgId],
    enabled: !!orgId,
    // Quem muda isto é o servidor, sem passar por esta tela.
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async (): Promise<FollowupExecution[]> => {
      const { data, error } = await supabase
        .from("followup_executions")
        .select("*, conversation:conversations(channel, phone_number, channel_contact_name, contact:contacts(first_name, last_name))")
        .eq("org_id", orgId!)
        .order("next_attempt_at", { ascending: true, nullsFirst: false })
        .order("updated_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as FollowupExecution[];
    },
  });
}

/** Com quem é a conversa, como na lista de conversas. */
export const nomeDaExecucao = (e: FollowupExecution): string =>
  e.conversation ? conversationName(e.conversation) : "Conversa removida";

export function useUpsertFollowupConfig() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: { is_active?: boolean; max_attempts?: number; on_limit_reached?: string }) => {
      if (!orgId) throw new Error("Organização não carregada.");
      const { error } = await supabase
        .from("followup_configs")
        .upsert({ org_id: orgId, ...patch, updated_at: new Date().toISOString() }, { onConflict: "org_id" });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["followup-config", orgId] }),
  });
}

/** Anexo de uma etapa (Parte 10): tipo + upload no bucket OU URL externa. */
export interface FollowupStepMedia {
  media_type: "image" | "document" | "video" | null;
  media_path: string | null;
  media_url: string | null;
  media_filename: string | null;
}

/** O modelo aprovado que sai no lugar da mensagem depois de 24 horas, na Meta e no Zernio. */
export interface ModeloDaEtapa {
  template_name: string | null;
  template_language: string | null;
  template_variables: VariavelDoModelo[];
}

export function useSaveFollowupStep() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      input: {
        id?: string;
        delay_hours: number;
        message_template: string;
        order: number;
      } & Partial<FollowupStepMedia & ModeloDaEtapa>,
    ) => {
      if (!orgId) throw new Error("Organização não carregada.");
      const { id, template_variables, ...resto } = input;
      const fields = { ...resto, ...(template_variables ? { template_variables: template_variables as unknown as Json } : {}) };
      if (id) {
        const { error } = await supabase.from("followup_steps").update(fields).eq("id", id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("followup_steps").insert({ org_id: orgId, ...fields });
        if (error) throw error;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["followup-steps", orgId] }),
  });
}

/**
 * Sobe o anexo de uma etapa para o bucket whatsapp-media, no caminho
 * <org_id>/followup/<step_id>/<arquivo> — o prefixo org_id é o que as
 * policies do bucket exigem. Retorna o caminho gravado.
 */
export function useUploadFollowupMedia() {
  const orgId = useOrgId();
  return useMutation({
    mutationFn: async ({ stepId, file }: { stepId: string; file: File }): Promise<string> => {
      if (!orgId) throw new Error("Organização não carregada.");
      // O bucket recusa acima de 100 MB; conferir antes dá a frase certa.
      const erroDoAnexo = conferirAnexoDoWhatsapp(file);
      if (erroDoAnexo) throw new Error(erroDoAnexo);
      const safeName = file.name.replace(/[^\w.-]+/g, "_");
      const path = `${orgId}/followup/${stepId}/${Date.now()}-${safeName}`;
      const { error } = await supabase.storage
        .from("whatsapp-media")
        .upload(path, file, { upsert: false, contentType: file.type || undefined });
      // O limite global do Storage pode ser menor que o da pasta: frase em português, não o erro cru.
      if (error) throw arquivoGrandeDemais(error) ? new Error(MSG_ARQUIVO_GRANDE_DEMAIS) : error;
      return path;
    },
  });
}

export function useDeleteFollowupStep() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("followup_steps").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["followup-steps", orgId] }),
  });
}
