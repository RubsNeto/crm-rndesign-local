import type { MessageTemplate } from "@/hooks/useMessageTemplates";

/** A escolha de não usar modelo, nos seletores. */
export const SEM_MODELO = "__none__";

/** Nome e idioma juntos: o mesmo nome pode existir em mais de um idioma. */
export const chaveDoModelo = (m: Pick<MessageTemplate, "name" | "language">): string => `${m.name}|${m.language}`;

/** A chave de volta no nome e no idioma; null quando a escolha é não usar modelo. */
export function modeloDaChave(chave: string): { nome: string; idioma: string } | null {
  if (!chave || chave === SEM_MODELO) return null;
  const [nome, idioma] = chave.split("|");
  return { nome, idioma };
}

/** Só estes saem: os em revisão e os recusados a Meta não entrega. */
export const modelosAprovados = (lista: { templates: MessageTemplate[] } | undefined): MessageTemplate[] =>
  (lista?.templates ?? []).filter((t) => t.status === "APPROVED");
