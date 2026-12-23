import { ACTIONS, TRIGGERS, type AutomationCondition, type TriggerType } from "@/hooks/useAutomations";
import { CONTACT_STATUS_LABEL } from "@/hooks/useContacts";
import { rotuloDaOrigem } from "@/lib/origem";

/** Uma opção de lista: o `value` é o gravado, o `label` é o da tela. */
type Opcao = { readonly value: string; readonly label: string };

/** Campos que as condições costumam usar; "Origem" é o que separa formulário, anúncio, indicação. */
export const CAMPOS_CONDICAO = [
  { value: "source", label: "Origem" },
  { value: "status", label: "Status" },
  { value: "email", label: "E-mail" },
  { value: "phone", label: "Telefone" },
  { value: "title", label: "Título (negócio)" },
  { value: "stage_id", label: "Etapa" },
] as const satisfies readonly Opcao[];

export const COMPARACOES: { value: AutomationCondition["op"]; label: string }[] = [
  { value: "eq", label: "igual a" },
  { value: "neq", label: "diferente de" },
  { value: "contains", label: "contém" },
];

/** O status que cada gatilho leva. Nos outros o evento não traz status, e o campo segue livre. */
export const STATUS_DO_GATILHO: Partial<Record<TriggerType, readonly Opcao[]>> = {
  contact_created: Object.entries(CONTACT_STATUS_LABEL).map(([value, label]) => ({ value, label })),
  // Ganhar ou perder não muda a etapa: com esses status a regra nunca rodaria.
  deal_stage_changed: [{ value: "open", label: "Em aberto" }],
  deal_won: [{ value: "won", label: "Ganho" }],
  deal_lost: [{ value: "lost", label: "Perdido" }],
};

/** O que a pessoa precisa saber do gatilho antes de escolher as ações. */
export const DICA_DO_GATILHO: Partial<Record<TriggerType, string>> = {
  form_submitted: "Roda em todos os formulários. Para valer em um só, escolha a automação dentro dele.",
  deal_stage_changed: "Marcar como ganho ou perdido não muda a etapa. Para isso, use “Negócio ganho” ou “Negócio perdido”.",
};

/** Prazo da tarefa, em dias depois do evento, gravado em `due_days`. */
export const PRAZOS_DA_TAREFA: readonly Opcao[] = [
  { value: "0", label: "No mesmo dia" },
  { value: "1", label: "1 dia depois" },
  { value: "2", label: "2 dias depois" },
  { value: "3", label: "3 dias depois" },
  { value: "7", label: "7 dias depois" },
];

/** O prazo por extenso, inclusive o que não está na lista (o que a IA do kit inicial escolheu). */
export const rotuloDoPrazo = (dias: string) =>
  PRAZOS_DA_TAREFA.find((p) => p.value === dias)?.label ?? `${dias} dias depois`;

// --- A regra por extenso, para quem só vai ler (a prévia da Biblioteca) ------

/** O que cada ação mostra: só o texto escrito. Os outros parâmetros são ids. */
const TEXTO_ESCRITO = new Set(["title", "message", "instruction"]);

export function textoDoGatilho(gatilho: { type?: string; label?: string } | null | undefined): string {
  return TRIGGERS.find((t) => t.value === gatilho?.type)?.label ?? gatilho?.label ?? "Gatilho não descrito";
}

/** "Criar tarefa: Fazer o primeiro contato (no mesmo dia)". */
export function textoDaAcao(acao: { type?: string; label?: string; params?: Record<string, string> } | null | undefined): string {
  const meta = ACTIONS.find((a) => a.value === acao?.type);
  if (!meta) return acao?.label ?? "Ação não descrita";
  const texto = TEXTO_ESCRITO.has(meta.param) ? acao?.params?.[meta.param] : undefined;
  const prazo = acao?.params?.due_days;
  return `${meta.label}${texto ? `: ${texto}` : ""}${prazo ? ` (${rotuloDoPrazo(prazo).toLowerCase()})` : ""}`;
}

/** "Origem diferente de Formulário do site". */
export function textoDaCondicao(condicao: AutomationCondition, gatilho: string | undefined): string {
  const campo = CAMPOS_CONDICAO.find((c) => c.value === condicao.field)?.label ?? condicao.field;
  const comparacao = COMPARACOES.find((c) => c.value === condicao.op)?.label ?? condicao.op;
  const valor =
    condicao.field === "source" ? rotuloDaOrigem(condicao.value)
    : condicao.field === "status"
      ? STATUS_DO_GATILHO[gatilho as TriggerType]?.find((o) => o.value === condicao.value)?.label ?? condicao.value
    : condicao.value;
  return `${campo} ${comparacao} ${valor}`;
}
