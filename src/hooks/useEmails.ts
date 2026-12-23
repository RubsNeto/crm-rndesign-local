import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import { useOrgId } from "@/hooks/useOrgId";
import { todasAsLinhas, type RespostaDePagina } from "@/lib/paginas";
import { reler, telasDoEmail } from "@/lib/releitura";
import type { Database } from "@/integrations/supabase/types";

export type Email = Database["public"]["Tables"]["emails"]["Row"];

type Contato = { id: string; first_name: string; last_name: string | null } | null;

/** O e-mail na lista, sem o corpo: a lista lê todos, e o corpo só interessa na conversa aberta. */
export type EmailDaLista = Pick<Email, "id" | "thread_id" | "subject" | "from_email" | "direction" | "status" | "sent_at" | "created_at">;
const COLUNAS_DA_LISTA = "id, thread_id, subject, from_email, direction, status, sent_at, created_at, contact:contacts(id, first_name, last_name)";

/** Uma conversa: o e-mail mais recente, quantos são e o contato. */
export interface EmailThread {
  threadId: string;
  latest: EmailDaLista;
  count: number;
  contact: Contato;
}

type EmailRow = EmailDaLista & { contact: Contato };

/** O `created_at` do que veio do Gmail é a hora da sincronização, e não a do e-mail. */
const instante = (e: Pick<Email, "sent_at" | "created_at">) => new Date(e.sent_at ?? e.created_at).getTime();

/** Todos os e-mails da empresa, com o contato (base para agrupar em conversas). */
function useEmailList() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["email-threads", orgId],
    enabled: !!orgId,
    // Cadência, automação e a sincronização dos colegas também escrevem aqui: sempre lida ao abrir.
    refetchOnMount: "always",
    queryFn: () => todasAsLinhas<EmailRow>((de, ate) => supabase
      .from("emails")
      .select(COLUNAS_DA_LISTA)
      .eq("org_id", orgId!)
      .order("id")
      .range(de, ate) as unknown as RespostaDePagina<EmailRow>),
  });
}

/** Agrupa os e-mails em conversas (o mais recente representa a conversa). */
export function useEmailThreads() {
  const { data: emails, ...rest } = useEmailList();

  const threads = useMemo<EmailThread[]>(() => {
    const map = new Map<string, EmailThread>();
    // Do mais novo para o mais velho: o primeiro de cada conversa é o último dela, e a lista já sai em ordem.
    for (const email of [...(emails ?? [])].sort((a, b) => instante(b) - instante(a))) {
      const key = email.thread_id ?? email.id;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        existing.contact = existing.contact ?? email.contact;
      } else {
        map.set(key, { threadId: key, latest: email, count: 1, contact: email.contact });
      }
    }
    return [...map.values()];
  }, [emails]);

  return { data: threads, ...rest };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Todos os e-mails de uma conversa, em ordem cronológica. */
export function useThreadEmails(threadId: string | null) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["thread-emails", threadId],
    enabled: !!threadId && !!orgId,
    refetchOnMount: "always",
    queryFn: async (): Promise<Email[]> => {
      const daEmpresa = supabase.from("emails").select("*").eq("org_id", orgId!);
      // A conversa do Gmail tem o id dele, que não é uuid: comparado com `id`, o banco recusa a consulta inteira.
      const { data, error } = await (UUID.test(threadId!)
        ? daEmpresa.or(`thread_id.eq.${threadId},id.eq.${threadId}`)
        : daEmpresa.eq("thread_id", threadId!)
      ).order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []).sort((a, b) => instante(a) - instante(b));
    },
  });
}

/** Envia um e-mail (edge function send-email), que o registra em `emails`. */
export function useSendEmail() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      to: string;
      subject: string;
      body_html: string;
      contact_id?: string | null;
      deal_id?: string | null;
      thread_id?: string | null;
    }) => {
      const { data, error } = await supabase.functions.invoke("send-email", { body: input });
      if (error) throw await erroDeFunction(error, "Não foi possível enviar o e-mail. Tente de novo.");
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => reler(queryClient, telasDoEmail(orgId)),
  });
}
