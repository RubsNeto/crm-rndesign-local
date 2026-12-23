import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import { relerConversa } from "@/hooks/useConversations";
import { useOrgId } from "@/hooks/useOrgId";
import { reler } from "@/lib/releitura";
import { useWhatsAppSetup } from "@/hooks/useWhatsAppConfig";
import { viaValor } from "@/lib/via";

export interface MessageTemplate {
  id: string | null;
  name: string;
  status: "APPROVED" | "PENDING" | "REJECTED" | string;
  category: string;
  language: string;
  body_text: string;
  /** Quantas variáveis o corpo espera. A campanha precisa entregar exatamente isso. */
  param_count: number;
}

export const TEMPLATE_STATUS_LABEL: Record<string, string> = {
  APPROVED: "Aprovado",
  PENDING: "Em revisão",
  REJECTED: "Rejeitado",
};

export const TEMPLATE_CATEGORY_LABEL: Record<string, string> = {
  MARKETING: "Marketing",
  UTILITY: "Utilidade",
  AUTHENTICATION: "Autenticação",
};

/**
 * Os modelos do WhatsApp. Cada número tem os dele: `conta` diz de qual, e sem ela vale o
 * provedor oficial ligado (Meta antes do Zernio).
 *
 * A lista vem direto do provedor a cada consulta. Não há cópia no banco, porque a situação
 * muda do lado da Meta durante a revisão e a cópia ficaria velha sem avisar.
 */
export function useMessageTemplates(enabled = true, conta?: string | null) {
  const orgId = useOrgId();
  // Só a API Oficial (Meta) e o Zernio têm modelos; com Evolution a function
  // responde 400 por design, então nem chamamos (evitava 400 recorrente em
  // telas que listam modelos sem olhar o canal, como Configurações > Agenda).
  const { data: canal } = useWhatsAppSetup();
  const provedorComTemplate = !!canal?.temProvedorOficial;
  return useQuery({
    queryKey: ["message-templates", orgId, conta ?? null],
    enabled: !!orgId && enabled && provedorComTemplate,
    queryFn: async (): Promise<{ provider: string; templates: MessageTemplate[] }> => {
      const { data, error } = await supabase.functions.invoke("message-templates", {
        body: { action: "list", ...(conta ? { conta } : {}) },
      });
      if (error) throw await erroDeFunction(error, "Não foi possível carregar os modelos. Tente de novo.");
      if (data?.error) throw new Error(data.error);
      return { provider: data?.provider ?? "", templates: data?.templates ?? [] };
    },
  });
}

export interface CreateTemplateInput {
  /** O número que vai ter o modelo. Sem ele, vale o provedor oficial ligado. */
  conta?: string;
  name: string;
  category: "MARKETING" | "UTILITY" | "AUTHENTICATION";
  language: string;
  body_text: string;
  footer_text?: string;
  /** Um valor de exemplo por placeholder posicional do corpo ({{1}}, {{2}}, ...). */
  example_params: string[];
}

export function useCreateMessageTemplate() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateTemplateInput) => {
      const { data, error } = await supabase.functions.invoke("message-templates", {
        body: { action: "create", ...input },
      });
      if (error) throw await erroDeFunction(error, "Não foi possível criar o modelo. Tente de novo.");
      if (data?.error) throw new Error(data.error);
      return data.template as { name: string; status: string };
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["message-templates", orgId] }),
  });
}

export interface SendTemplateInput {
  conversationId: string;
  templateName: string;
  templateLanguage: string;
  /** Um valor por variável do corpo, na ordem ({{1}}, {{2}}, ...). */
  params: string[];
}

/** Envia um modelo aprovado dentro de uma conversa (janela de 24h fechada). */
export function useSendTemplateMessage() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: SendTemplateInput) => {
      const { data, error } = await supabase.functions.invoke("send-template-message", {
        body: {
          conversation_id: input.conversationId,
          template_name: input.templateName,
          template_language: input.templateLanguage,
          params: input.params,
        },
      });
      if (error) throw await erroDeFunction(error, "Não foi possível enviar o modelo. Tente de novo.");
      if (data?.error) throw new Error(data.error);
      // Momento de valor da telemetria: a equipe respondeu o cliente, aqui com um modelo. Na
      // conversa de demonstração o envio é simulado e não conta.
      if (!data?.simulated) viaValor("mensagem_enviada");
    },
    onSuccess: (_data, { conversationId }) =>
      Promise.all([reler(queryClient, [["messages", conversationId]]), relerConversa(queryClient, orgId, conversationId)]),
  });
}
