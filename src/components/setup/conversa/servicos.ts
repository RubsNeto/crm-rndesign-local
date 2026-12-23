import { useMemo, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useAIConfig, useImportFAQs, useImportObjections, useUpsertAIConfig, type AIConfigInsert } from "@/hooks/useAIConfig";
import { useGenerateSystemPrompt, type PromptGerado } from "@/hooks/useGenerateSystemPrompt";
import { acrescentarMotivosDePerda, useApplyPipeline, useOrganization, useUpdateOrganization } from "@/hooks/useSetup";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import { useTemChaveDaIA } from "@/hooks/useChaveDaIA";
import { todasAsLinhas } from "@/lib/paginas";
import { normalizar } from "./interpretar";

/**
 * O que as ações da conversa (acoes/) podem fazer no mundo.
 *
 * É a mesma camada de dados de Configurações (os mesmos hooks e tabelas), só
 * que entregue como funções simples: os roteiros não conhecem React Query nem
 * Supabase, e os testes deles passam um objeto de mentira no lugar. O canal
 * não passa por aqui: ele é uma tela (TelaCanal), com os hooks diretos.
 */

/** Como o diálogo da chave fechou: com a chave guardada, ou sem ela. */
export type FimDoPedidoDeChave = "guardada" | "depois";

/** O que a IA entende de uma descrição livre do negócio (extract-business-profile). */
export interface PerfilDoNegocio {
  name: string;
  business_sector: string;
  business_model: string;
  business_description: string;
  target_audience: string;
  main_problem_solved: string;
  brand_tone: string;
}

export interface Servicos {
  org: () => Record<string, unknown> | null;
  negocio: {
    /** Lê a descrição livre e devolve os campos; campo sem informação vem "". */
    extrair: (texto: string) => Promise<PerfilDoNegocio>;
    gravar: (patch: Record<string, unknown>) => Promise<void>;
  };
  atendente: {
    /** Prompt já salvo em Configurações › IA, para não gerar outro por cima. */
    configExistente: () => Promise<{ system_prompt: string | null; agent_name: string | null; is_active: boolean | null } | null>;
    gerar: (nome: string, ajustes?: string) => Promise<PromptGerado>;
    salvar: (patch: Partial<Omit<AIConfigInsert, "org_id">> & { versionNote?: string }) => Promise<unknown>;
    /**
     * Acrescenta as que ainda não estão na base e devolve quantas entraram. `soSeVazia`: com
     * alguma já guardada, não entra nenhuma (ENT-5).
     */
    importarFaqs: (faqs: PromptGerado["faqs"], soSeVazia: boolean) => Promise<number>;
    importarObjecoes: (objecoes: PromptGerado["objections"], soSeVazia: boolean) => Promise<number>;
  };
  funil: {
    aplicar: (input: { stages: string[]; lossReasons: string[] }) => Promise<{ substituiu: boolean; etapas: number }>;
    contarNegocios: () => Promise<number>;
    /** Os nomes das etapas do funil padrão, na ordem (o funil que veio com os dados). */
    etapasAtuais: () => Promise<string[]>;
    /** Acrescenta só os motivos de perda que faltam, sem mexer nas etapas. Devolve quantos entraram. */
    acrescentarMotivos: (lossReasons: string[]) => Promise<number>;
  };
  chave: {
    /** A empresa tem a chave da Anthropic agora (null enquanto não se sabe). */
    tem: () => boolean | null;
    /** Abre o diálogo da chave e resolve quando ele fecha. */
    pedir: () => Promise<FimDoPedidoDeChave>;
  };
}

export interface OpcoesServicos {
  /** Quem monta a conversa abre o diálogo da chave (fora dos balões) e resolve quando ele fecha. */
  pedirChave: () => Promise<FimDoPedidoDeChave>;
}

/** O que ainda não está na base, comparado sem acento, caixa nem pontuação. */
function asNovas<T>(itens: T[], texto: (item: T) => string, naBase: string[], soSeVazia: boolean): T[] {
  if (soSeVazia && naBase.length > 0) return [];
  const vistas = new Set(naBase.map(normalizar));
  return itens.filter((item) => {
    const chave = normalizar(texto(item));
    if (vistas.has(chave)) return false;
    vistas.add(chave);
    return true;
  });
}

/** Monta os serviços a partir dos hooks reais. Vive no motor da conversa. */
export function useServicos({ pedirChave }: OpcoesServicos): Servicos {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  const { data: org } = useOrganization();
  const { data: aiConfig } = useAIConfig();
  const gerarPrompt = useGenerateSystemPrompt();
  const upsertConfig = useUpsertAIConfig();
  const importarFaqs = useImportFAQs();
  const importarObjecoes = useImportObjections();
  const aplicarPipeline = useApplyPipeline();
  const atualizarOrg = useUpdateOrganization();
  const { data: temChave } = useTemChaveDaIA();

  // Leituras que mudam com o tempo ficam atrás de refs: a ação lê o valor de
  // agora, não o do fechamento em que o objeto foi montado.
  const orgRef = useRef(org); orgRef.current = org;
  const aiRef = useRef(aiConfig); aiRef.current = aiConfig;
  const temChaveRef = useRef(temChave); temChaveRef.current = temChave;
  const pedirChaveRef = useRef(pedirChave); pedirChaveRef.current = pedirChave;

  return useMemo<Servicos>(() => ({
    org: () => (orgRef.current as Record<string, unknown> | null) ?? null,
    negocio: {
      extrair: async (texto) => {
        const { data, error } = await supabase.functions.invoke("extract-business-profile", { body: { texto } });
        if (error) throw await erroDeFunction(error, "Não consegui entender o negócio agora.");
        if (data?.error) throw new Error(data.error);
        return data.perfil as PerfilDoNegocio;
      },
      gravar: async (patch) => {
        await atualizarOrg.mutateAsync(patch);
        // A próxima parte da conversa (a atendente) lê a organização já com
        // isto; o refetch da invalidação chega depois e confirma.
        queryClient.setQueryData(["organization", orgId], (anterior: Record<string, unknown> | undefined) => (anterior ? { ...anterior, ...patch } : anterior));
      },
    },
    atendente: {
      configExistente: async () => {
        // O cache do hook basta quando já carregou; senão lê direto.
        if (aiRef.current) return { system_prompt: aiRef.current.system_prompt, agent_name: aiRef.current.agent_name, is_active: aiRef.current.is_active };
        if (!orgId) return null;
        const { data, error } = await supabase.from("ai_messaging_config").select("system_prompt, agent_name, is_active").eq("org_id", orgId).maybeSingle();
        // Falhar não é "não tem": quem chama escreveria outra atendente por cima da guardada.
        if (error) throw error;
        return data ?? null;
      },
      gerar: (nome, ajustes) => gerarPrompt.mutateAsync({ agentName: nome, ajustes }),
      salvar: (patch) => upsertConfig.mutateAsync(patch),
      importarFaqs: async (faqs, soSeVazia) => {
        if (faqs.length === 0) return 0;
        const naBase = await todasAsLinhas((de, ate) =>
          supabase.from("ai_knowledge_faqs").select("question").eq("org_id", orgId ?? "").order("id").range(de, ate));
        const novas = asNovas(faqs, (f) => f.question, naBase.map((f) => f.question), soSeVazia);
        if (novas.length > 0) await importarFaqs.mutateAsync(novas);
        return novas.length;
      },
      importarObjecoes: async (objecoes, soSeVazia) => {
        if (objecoes.length === 0) return 0;
        const naBase = await todasAsLinhas((de, ate) =>
          supabase.from("ai_knowledge_objections").select("objection").eq("org_id", orgId ?? "").order("id").range(de, ate));
        const novas = asNovas(objecoes, (o) => o.objection, naBase.map((o) => o.objection), soSeVazia);
        if (novas.length > 0) await importarObjecoes.mutateAsync(novas);
        return novas.length;
      },
    },
    funil: {
      aplicar: (input) => aplicarPipeline.mutateAsync(input),
      contarNegocios: async () => {
        if (!orgId) return 0;
        const { count, error } = await supabase.from("deals").select("id", { count: "exact", head: true }).eq("org_id", orgId);
        if (error) throw error;
        return count ?? 0;
      },
      etapasAtuais: async () => {
        if (!orgId) return [];
        // O mesmo funil que useApplyPipeline mexe: o padrão, ou o primeiro que houver.
        const { data: pipeline, error } = await supabase.from("pipelines").select("id").eq("org_id", orgId)
          .order("is_default", { ascending: false }).limit(1).maybeSingle();
        if (error) throw error;
        if (!pipeline) return [];
        const { data: etapas, error: erroEtapas } = await supabase.from("pipeline_stages").select("name").eq("pipeline_id", pipeline.id).order("order");
        if (erroEtapas) throw erroEtapas;
        return (etapas ?? []).map((e) => e.name);
      },
      acrescentarMotivos: async (lossReasons) => {
        if (!orgId) return 0;
        return acrescentarMotivosDePerda(orgId, lossReasons);
      },
    },
    chave: {
      tem: () => temChaveRef.current ?? null,
      pedir: () => pedirChaveRef.current(),
    },
  // As mutations do React Query são estáveis entre renders; o resto lê de refs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [orgId]);
}
