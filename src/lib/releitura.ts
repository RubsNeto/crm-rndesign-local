import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { CHAVE_BUSCA_DE_CONTATOS, CHAVE_BUSCA_DE_EMPRESAS } from "@/hooks/useBuscaDeVinculos";

/**
 * O app não relê nada sozinho (App.tsx): quem grava diz quais leituras mostram o que mudou, na
 * própria lista ou pelo nome em outra tela. A chave sem id vale para todos os registros dela.
 *
 * Marcar relê na hora o que está na tela. O resto é lido quando a tela dele abrir.
 */

/**
 * Marca as leituras e espera as que estão na tela. Devolvida no `onSuccess`, a gravação só termina
 * com o dado novo à vista: sem esperar, o botão volta por um instante com o estado antigo.
 */
export function reler(queryClient: QueryClient, chaves: readonly QueryKey[]): Promise<unknown> {
  return Promise.all(chaves.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

/**
 * Onde o negócio aparece fora de Negócios: o histórico dele e o do contato (o banco registra ali
 * a mudança de etapa, o ganho, o perdido e o reaberto), a gaveta da empresa, Tarefas e os números
 * de Produtos.
 */
export function negocioNasOutrasTelas(orgId: string | null): QueryKey[] {
  return [["deal_timeline"], ["contact_timeline"], ["company-deals"], ["activities", orgId], ["product-metrics", orgId]];
}

/** Criou, mudou ou apagou um negócio. */
export function telasDoNegocio(orgId: string | null, id?: string): QueryKey[] {
  return [["deals", orgId], ...(id ? [["deal", id]] : []), ...negocioNasOutrasTelas(orgId)];
}

/** Criou um negócio ou uma reunião: pela Pontuação, o contato pode ganhar pontos. */
export function pontosDoContato(orgId: string | null): QueryKey[] {
  return [["contacts", orgId], ["contact"], ["score-history"]];
}

/** Criou, mudou ou apagou uma empresa: o nome dela aparece no contato, no negócio e na tarefa. */
export function telasDaEmpresa(orgId: string | null, id?: string): QueryKey[] {
  return [
    ["companies", orgId], ...(id ? [["company", id]] : []), [CHAVE_BUSCA_DE_EMPRESAS],
    ["contacts", orgId], ["contact"], [CHAVE_BUSCA_DE_CONTATOS], ["deals", orgId], ["deal"], ["activities", orgId],
  ];
}

/**
 * Uma importação (planilha ou CRM) entrou, parou no meio ou foi desfeita. Além dos contatos, das
 * empresas e dos negócios, ela cria etiquetas, campos personalizados e origens.
 */
export function telasDaImportacao(orgId: string | null): QueryKey[] {
  const chaves: QueryKey[] = [
    ["imports", orgId], ["crm-connections", orgId], ["reports", orgId], ["tags", orgId],
    ["custom-field-definitions", orgId], ["contact-sources", orgId], ["company"],
    ...telasDoContato(orgId), ...telasDaEmpresa(orgId), ...telasDoNegocio(orgId),
  ];
  // Os três repetem telas: marcar duas vezes leria duas vezes.
  return [...new Map(chaves.map((chave) => [JSON.stringify(chave), chave])).values()];
}

/** Enviou ou trouxe e-mails do Gmail: a conta (que pode ter caído), a lista, a conversa e os históricos. Quem liga ao contato é o servidor. */
export function telasDoEmail(orgId: string | null): QueryKey[] {
  return [["email-connection", orgId], ["email-threads", orgId], ["thread-emails"], ["contact_timeline"], ["deal_timeline"]];
}

/** Criou, mudou, juntou ou apagou um contato: o nome dele aparece em quase toda tela. */
export function telasDoContato(orgId: string | null, id?: string): QueryKey[] {
  return [
    ["contacts", orgId], id ? ["contact", id] : ["contact"], [CHAVE_BUSCA_DE_CONTATOS], ["company-contacts"],
    ["contact_timeline"], ["deals", orgId], ["deal"], ["activities", orgId], ["appointments", orgId],
    ["conversations", orgId], ["conversation"], ["email-threads", orgId],
  ];
}
