import { useEffect, useId } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { exigirQueGravou } from "@/lib/gravacao";
import { PAGINA, todasAsLinhas } from "@/lib/paginas";
import { reler, telasDoContato } from "@/lib/releitura";
import { chaveDoTelefone } from "@/lib/telefone";
import type { Database } from "@/integrations/supabase/types";

export type ContactStatus = Database["public"]["Enums"]["contact_status"];
type ContactRow = Database["public"]["Tables"]["contacts"]["Row"];
export type ContactInsert = Database["public"]["Tables"]["contacts"]["Insert"];

export interface Contact extends ContactRow {
  company: { id: string; name: string } | null;
  contact_tags: { tag: { id: string; name: string; color: string } | null }[];
}

export const CONTACT_STATUS_LABEL: Record<ContactStatus, string> = {
  lead: "Lead",
  prospect: "Prospect",
  customer: "Cliente",
  churned: "Perdido",
};

/** O contato com a empresa e as tags, como a lista e a ficha mostram. */
export const SELECT_DO_CONTATO = `
  *,
  company:companies(id, name),
  contact_tags(tag:tags(id, name, color))
` as const;

/** Uma importação ou uma leva de mensagens muda muitos contatos juntos: a lista lê de novo uma vez só. */
const ESPERA_DO_AO_VIVO = 800;

/** Mudou um contato no banco (outra pessoa, o WhatsApp, uma importação): as listas de contatos leem de novo. */
export function useContatosAoVivo() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  // O tópico é único por instância: dois componentes montados ao mesmo tempo reusariam o mesmo
  // canal, e registrar `postgres_changes` depois do `subscribe()` do primeiro lança erro.
  const instanceId = useId();

  useEffect(() => {
    if (!orgId) return;
    let espera: number | undefined;
    const channel = supabase
      .channel(`contacts:${orgId}:${instanceId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "contacts", filter: `org_id=eq.${orgId}` },
        () => {
          if (espera !== undefined) return;
          espera = window.setTimeout(() => {
            espera = undefined;
            void queryClient.invalidateQueries({ queryKey: ["contacts", orgId] });
          }, ESPERA_DO_AO_VIVO);
        },
      )
      .subscribe();
    return () => {
      window.clearTimeout(espera);
      supabase.removeChannel(channel);
    };
  }, [orgId, queryClient, instanceId]);
}

/** O que basta para achar duplicatas e escolher qual dos dois fica. */
export type ContatoParaConferir = Pick<
  Contact, "id" | "first_name" | "last_name" | "email" | "phone" | "whatsapp_phone" | "status" | "lead_score" | "created_at"
>;

/** Todos os contatos que a pessoa vê, só com o que a verificação de duplicatas usa. Lidos com a janela aberta. */
export function useContatosParaConferir(ligado: boolean) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["contacts", orgId, "conferir"],
    enabled: !!orgId && ligado,
    queryFn: () =>
      todasAsLinhas<ContatoParaConferir>((de, ate) => supabase
        .from("contacts")
        .select("id, first_name, last_name, email, phone, whatsapp_phone, status, lead_score, created_at")
        .eq("org_id", orgId!)
        // Contato absorvido por um merge some das listas, mas segue no banco.
        .is("merged_into_id", null)
        .order("id")
        .range(de, ate)),
  });
}

export interface JaExistem {
  emails: Set<string>;
  telefones: Set<string>;
}

/**
 * Dos e-mails e telefones de um arquivo, quais já são de alguém na empresa. A conferência é no
 * servidor, sobre a base toda, inclusive o cliente que está com um colega.
 */
export function useJaExistem(emails: string[], telefones: string[]) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["contacts", orgId, "ja-existem", emails, telefones],
    enabled: !!orgId && emails.length + telefones.length > 0,
    staleTime: 0,
    queryFn: async (): Promise<JaExistem> => {
      const achados: JaExistem = { emails: new Set(), telefones: new Set() };
      for (let i = 0; i < Math.max(emails.length, telefones.length); i += PAGINA / 2) {
        // Metade da página para cada tipo: a resposta nunca passa das 1.000 linhas do PostgREST.
        const { data, error } = await supabase.rpc("contatos_que_ja_existem", {
          p_emails: emails.slice(i, i + PAGINA / 2),
          p_telefones: telefones.slice(i, i + PAGINA / 2),
        });
        if (error) throw error;
        for (const { tipo, valor } of data ?? []) (tipo === "email" ? achados.emails : achados.telefones).add(valor);
      }
      return achados;
    },
  });
}

export function useContact(id: string | null) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["contact", id],
    enabled: !!id && !!orgId,
    queryFn: async (): Promise<Contact | null> => {
      const { data, error } = await supabase
        .from("contacts")
        .select(SELECT_DO_CONTATO)
        .eq("id", id!)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as unknown as Contact | null;
    },
  });
}

export function useCreateContact() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: Omit<ContactInsert, "org_id">) => {
      if (!orgId) throw new Error("Organização não carregada. Recarregue a página.");
      const { data, error } = await supabase
        .from("contacts")
        .insert({ ...input, org_id: orgId })
        .select("id")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => reler(queryClient, telasDoContato(orgId)),
  });
}

export function useUpdateContact() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...patch }: { id: string } & Partial<ContactInsert>) => {
      const { data, error } = await supabase
        .from("contacts")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("id");
      if (error) throw error;
      exigirQueGravou(data, "Este contato");
    },
    onSuccess: (_data, { id }) => reler(queryClient, telasDoContato(orgId, id)),
  });
}

export function useDeleteContact() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from("contacts").delete().eq("id", id).select("id");
      if (error) throw error;
      exigirQueGravou(data, "Este contato");
    },
    onSuccess: () => reler(queryClient, telasDoContato(orgId)),
  });
}

/** Importação CSV: insere em lotes de 1.000 e devolve quantos entraram. */
export function useImportContacts() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (rows: Omit<ContactInsert, "org_id">[]) => {
      if (!orgId) throw new Error("Organização não carregada. Recarregue a página.");
      if (rows.length === 0) return { inserted: 0 };

      let inserted = 0;
      for (let i = 0; i < rows.length; i += PAGINA) {
        const lote = rows.slice(i, i + PAGINA).map((r) => ({ ...r, org_id: orgId }));
        const { data, error } = await supabase.from("contacts").insert(lote).select("id");
        if (error) throw error;
        inserted += data?.length ?? 0;
      }
      return { inserted };
    },
    onSuccess: () => reler(queryClient, telasDoContato(orgId)),
  });
}

/**
 * O e-mail como padrão do `ilike` sem curinga: `%`, `_` e a barra valem como o próprio caractere.
 * O `*` o PostgREST troca por `%`, sem escape: vai como `_`, que casa com um caractere só, e a
 * igualdade final confere. Assim os falsos positivos não enchem o limite e deixam o igual de fora.
 */
function semCuringa(email: string): string {
  return email.replace(/[\\%_]/g, (c) => `\\${c}`).replace(/\*/g, "_");
}

export interface DuplicadoDoContato {
  /** Outro contato com o mesmo e-mail, sem diferença de maiúscula: bloqueia. */
  porEmail: Contact | null;
  /** Outro contato com o mesmo telefone ou WhatsApp, em qualquer dos dois campos e escrito de qualquer jeito: só avisa. */
  porTelefone: Contact | null;
}

/**
 * Antes de gravar um contato (Parte 7 do Sprint 10A, revista em 16/11): quem já tem este e-mail e
 * quem já tem este telefone. Consulta o servidor: a lista em memória pode estar velha ou nem ter
 * carregado. O e-mail repetido bloqueia; o telefone só avisa, porque telefone de empresa é
 * dividido. Contato mesclado ou de demonstração não conta, e `excludeId` (o próprio, na edição)
 * também não.
 */
export function useCheckDuplicateContact() {
  const orgId = useOrgId();

  return useMutation({
    mutationFn: async (input: {
      email?: string | null;
      phone?: string | null;
      whatsapp_phone?: string | null;
      excludeId?: string;
    }): Promise<DuplicadoDoContato> => {
      if (!orgId) return { porEmail: null, porTelefone: null };
      const email = input.email?.trim() ?? "";
      const numeros = [...new Set([input.phone, input.whatsapp_phone].map(chaveDoTelefone).filter((v): v is string => !!v))];

      const buscarPorEmail = async (): Promise<Contact | null> => {
        if (!email) return null;
        let query = supabase
          .from("contacts")
          .select(SELECT_DO_CONTATO)
          .eq("org_id", orgId)
          .is("merged_into_id", null)
          .eq("is_demo", false)
          .ilike("email", semCuringa(email))
          .limit(10);
        if (input.excludeId) query = query.neq("id", input.excludeId);
        const { data, error } = await query;
        if (error) throw error;
        // O `_` no lugar do `*` ainda casa com outro caractere: a igualdade final é aqui.
        const alvo = email.toLowerCase();
        return ((data ?? []) as unknown as Contact[]).find((c) => (c.email ?? "").trim().toLowerCase() === alvo) ?? null;
      };

      const buscarPorTelefone = async (): Promise<Contact | null> => {
        if (numeros.length === 0) return null;
        let query = supabase
          .rpc("contatos_com_o_telefone", { p_telefones: numeros })
          .select(SELECT_DO_CONTATO)
          .eq("is_demo", false)
          .order("created_at")
          .limit(1);
        if (input.excludeId) query = query.neq("id", input.excludeId);
        const { data, error } = await query.maybeSingle();
        if (error) throw error;
        return (data ?? null) as unknown as Contact | null;
      };

      const [porEmail, porTelefone] = await Promise.all([buscarPorEmail(), buscarPorTelefone()]);
      return { porEmail, porTelefone };
    },
  });
}

/**
 * Junta dois contatos: tudo o que é do segundo passa para o primeiro, que completa com os dados dele
 * o que estava vazio. É uma função do banco, que faz tudo ou não faz nada (`juntar_contatos`).
 */
export function useMergeContacts() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ keepId, mergeId }: { keepId: string; mergeId: string }) => {
      const { error } = await supabase.rpc("juntar_contatos", { p_fica: keepId, p_sai: mergeId });
      if (error) throw error;
    },
    onSuccess: () => reler(queryClient, telasDoContato(orgId)),
  });
}
