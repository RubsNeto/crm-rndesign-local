import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { reler } from "@/lib/releitura";
import { useAuth } from "@/hooks/useAuth";
import { erroDeFunction } from "@/integrations/supabase/functionError";

/** Espelho de supabase/functions/_shared/starterKit.ts (o que a function devolve). */
export interface KitInicial {
  automations: { name: string; description: string; trigger: { type: string }; conditions: { field: string; op: string; value: string }[]; actions: { type: string; params: Record<string, string> }[] }[];
  followup: { max_attempts: number; on_limit_reached: string; steps: { delay_hours: number; message: string }[] } | null;
  sequences: { name: string; steps: { delay_days: number; subject: string; body_html: string }[] }[];
  email_templates: { name: string; subject: string; body_html: string }[];
  whatsapp_templates: { name: string; category: string; language: string; body_text: string; example_params: string[] }[];
  quick_replies: { shortcut: string; title: string; content: string }[];
}

export type BlocoKit = keyof KitInicial;

export const BLOCO_LABELS: Record<BlocoKit, string> = {
  automations: "Automações",
  followup: "Follow-up de WhatsApp",
  sequences: "Sequências de e-mail",
  email_templates: "Modelos de e-mail",
  whatsapp_templates: "Modelos de WhatsApp (para aprovação da Meta)",
  quick_replies: "Respostas rápidas",
};

/** Pede o kit à IA. Nada é gravado aqui. */
export function useGenerateStarterKit() {
  return useMutation({
    mutationFn: async (): Promise<KitInicial> => {
      const { data, error } = await supabase.functions.invoke("generate-starter-kit", { body: {} });
      if (error) throw await erroDeFunction(error, "Não foi possível gerar o kit.");
      if (data?.error) throw new Error(data.error);
      return data.kit as KitInicial;
    },
  });
}

export interface SelecaoKit {
  automations: number[];
  followup: boolean;
  sequences: number[];
  email_templates: number[];
  whatsapp_templates: number[];
  quick_replies: number[];
}

/**
 * A seleção com que o kit chega: tudo marcado, menos o follow-up quando a organização
 * já tem um montado: ele fica como está, e o do kit não entra (CFG-1).
 */
export function selecionarTudo(kit: KitInicial, { followupMontado = false }: { followupMontado?: boolean } = {}): SelecaoKit {
  return {
    automations: kit.automations.map((_, i) => i),
    followup: !!kit.followup && !followupMontado,
    sequences: kit.sequences.map((_, i) => i),
    email_templates: kit.email_templates.map((_, i) => i),
    whatsapp_templates: kit.whatsapp_templates.map((_, i) => i),
    quick_replies: kit.quick_replies.map((_, i) => i),
  };
}

/** Quantos itens a seleção tem. */
export const contarSelecao = ({ followup, ...listas }: SelecaoKit) =>
  Object.values(listas).reduce((soma, itens) => soma + itens.length, followup ? 1 : 0);

/**
 * O id de cada linha, guardado com o kit: aplicar de novo o mesmo kit, depois de uma falha no meio,
 * escreve as mesmas linhas, e o que já tinha entrado não entra outra vez (ENT-13).
 */
const idsDoKit = new WeakMap<KitInicial, Map<string, string>>();
function idDe(kit: KitInicial, linha: string): string {
  const ids = idsDoKit.get(kit) ?? new Map<string, string>();
  idsDoKit.set(kit, ids);
  const id = ids.get(linha) ?? crypto.randomUUID();
  ids.set(linha, id);
  return id;
}

/** O que já existe fica como está: o kit só acrescenta. */
const seFaltar = (onConflict: string) => ({ onConflict, ignoreDuplicates: true });

/** Quantas linhas entraram agora. */
async function novas(pedido: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>): Promise<number> {
  const { data, error } = await pedido;
  if (error) throw error;
  return data?.length ?? 0;
}

/** Já há um follow-up para perder: algum passo, ou a cadência ligada (CFG-1). */
async function temFollowup(orgId: string): Promise<boolean> {
  const [config, passos] = await Promise.all([
    supabase.from("followup_configs").select("is_active").eq("org_id", orgId).maybeSingle(),
    supabase.from("followup_steps").select("id").eq("org_id", orgId).limit(1),
  ]);
  const erro = config.error ?? passos.error;
  if (erro) throw erro;
  return !!config.data?.is_active || (passos.data ?? []).length > 0;
}

/**
 * Grava os itens escolhidos nas tabelas reais. Automações e follow-up nascem
 * desligados (o usuário liga quando quiser); templates de WhatsApp viram
 * rascunhos para aprovação em Campanhas > Modelos. O que a organização já tem
 * fica como está: a cadência montada, a resposta rápida do mesmo atalho e o
 * rascunho do mesmo nome. Devolve o que entrou agora.
 */
export function useApplyStarterKit() {
  const orgId = useOrgId();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ kit, selecao }: { kit: KitInicial; selecao: SelecaoKit }): Promise<Record<BlocoKit, number>> => {
      if (!orgId) throw new Error("Organização não carregada. Recarregue a página.");
      const feitos: Record<BlocoKit, number> = { automations: 0, followup: 0, sequences: 0, email_templates: 0, whatsapp_templates: 0, quick_replies: 0 };
      // Sem conferir o erro: se a data não ficar, só falta o aviso de "já aplicado".
      const marcarAplicado = () => supabase.from("organizations").update({ starter_kit_applied_at: new Date().toISOString() }).eq("id", orgId);

      try {
        for (const i of selecao.automations) {
          const a = kit.automations[i];
          if (!a) continue;
          feitos.automations += await novas(supabase.from("automations").upsert({
            id: idDe(kit, `automations-${i}`), org_id: orgId, name: a.name, description: a.description, is_active: false,
            trigger: a.trigger as never, conditions: a.conditions as never, actions: a.actions as never, created_by: user?.id ?? null,
          }, seFaltar("id")).select("id"));
        }

        if (selecao.followup && kit.followup) {
          const f = kit.followup;
          if (!(await temFollowup(orgId))) {
            // Sem `is_active`: a linha nova nasce desligada pelo banco, e a que já existe não é tocada nele.
            await novas(supabase.from("followup_configs").upsert(
              { org_id: orgId, max_attempts: f.max_attempts, on_limit_reached: f.on_limit_reached }, { onConflict: "org_id" },
            ).select("id"));
            const passos = f.steps.map((p, i) => ({ org_id: orgId, order: i, delay_hours: p.delay_hours, message_template: p.message }));
            if (await novas(supabase.from("followup_steps").insert(passos).select("id"))) feitos.followup = 1;
          }
        }

        for (const i of selecao.sequences) {
          const s = kit.sequences[i];
          if (!s) continue;
          const sequencia = idDe(kit, `sequences-${i}`);
          let linhas = await novas(supabase.from("email_sequences")
            .upsert({ id: sequencia, org_id: orgId, name: s.name, is_active: false }, seFaltar("id")).select("id"));
          for (const [j, passo] of s.steps.entries()) {
            const modelo = idDe(kit, `sequences-${i}-modelo-${j}`);
            linhas += await novas(supabase.from("email_templates")
              .upsert({ id: modelo, org_id: orgId, name: `${s.name}, etapa ${j + 1}`, subject: passo.subject, body_html: passo.body_html }, seFaltar("id")).select("id"));
            linhas += await novas(supabase.from("email_sequence_steps")
              .upsert({ id: idDe(kit, `sequences-${i}-passo-${j}`), org_id: orgId, sequence_id: sequencia, template_id: modelo, delay_days: passo.delay_days, order: j }, seFaltar("id")).select("id"));
          }
          if (linhas > 0) feitos.sequences++;
        }

        for (const i of selecao.email_templates) {
          const t = kit.email_templates[i];
          if (!t) continue;
          feitos.email_templates += await novas(supabase.from("email_templates")
            .upsert({ id: idDe(kit, `email_templates-${i}`), org_id: orgId, name: t.name, subject: t.subject, body_html: t.body_html }, seFaltar("id")).select("id"));
        }

        for (const i of selecao.whatsapp_templates) {
          const t = kit.whatsapp_templates[i];
          if (!t) continue;
          feitos.whatsapp_templates += await novas(supabase.from("whatsapp_template_drafts").upsert(
            { org_id: orgId, name: t.name, category: t.category, language: t.language, body_text: t.body_text, example_params: t.example_params as never, status: "draft" },
            seFaltar("org_id,name"),
          ).select("id"));
        }

        for (const i of selecao.quick_replies) {
          const q = kit.quick_replies[i];
          if (!q) continue;
          feitos.quick_replies += await novas(supabase.from("quick_replies").upsert(
            { org_id: orgId, shortcut: q.shortcut, title: q.title, message: q.content, created_by: user?.id ?? null },
            seFaltar("org_id,shortcut"),
          ).select("id"));
        }
      } catch (causa) {
        if (Object.values(feitos).every((n) => n === 0)) throw causa;
        await marcarAplicado();
        throw Object.assign(new Error("Só uma parte do kit entrou. Toque em Aplicar de novo: entra só o que falta."), { causa });
      }

      await marcarAplicado();
      return feitos;
    },
    // Também no erro: parte pode ter entrado.
    onSettled: () =>
      reler(queryClient, [
        "automations", "followup-config", "followup-steps", "email-sequences", "email-templates", "quick-replies",
        "whatsapp-template-drafts", "organization",
      ].map((chave) => [chave, orgId])),
  });
}
