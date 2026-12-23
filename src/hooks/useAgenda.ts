import { useEffect, useId } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";
import { useOrganization } from "@/hooks/useSetup";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import { pontosDoContato, reler } from "@/lib/releitura";
import type { Database } from "@/integrations/supabase/types";

/**
 * Agenda nativa (Sprint 12 B11): reuniões, política de agenda da org e
 * calendário externo (Nylas) do usuário. A IA e o cron escrevem na mesma
 * tabela; a tela acompanha por realtime.
 */

export type Appointment = Database["public"]["Tables"]["appointments"]["Row"] & {
  contacts?: { first_name: string; last_name: string | null; whatsapp_phone: string | null } | null;
};
export type SchedulingPolicy = Database["public"]["Tables"]["scheduling_policies"]["Row"];
export type AppointmentStatus = "scheduled" | "confirmed" | "completed" | "no_show" | "cancelled";

export const APPOINTMENT_STATUS_LABEL: Record<AppointmentStatus, string> = {
  scheduled: "Marcada",
  confirmed: "Confirmada",
  completed: "Realizada",
  no_show: "Não compareceu",
  cancelled: "Cancelada",
};
export const APPOINTMENT_SOURCE_LABEL: Record<string, string> = { ia: "pela IA", manual: "à mão", calcom: "pelo Cal.com" };
export const WEEKDAY_LABEL = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const CHAVE = "appointments";

function useInvalidar() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  // A reunião também entra no histórico do contato e do negócio (o banco registra lá) e pode dar pontos.
  return () => reler(queryClient, [
    [CHAVE, orgId], ["activities", orgId], ["contact_timeline"], ["deal_timeline"], ...pontosDoContato(orgId),
  ]);
}

/**
 * Espelha a reunião no calendário do responsável, em segundo plano: a reunião já está gravada, e a
 * tela não espera. Se não deu, avisa, porque ninguém vai ao Google Agenda conferir o que faltou.
 */
async function espelharNoCalendario(id: string, feito: "salva" | "cancelada"): Promise<void> {
  const { data, error } = await supabase.functions.invoke("calendar", { body: { action: "sync_event", appointment_id: id } });
  if (!error && data?.calendar_sync_status !== "error") return;
  // Assim a function respondia a quem não tem calendário próprio: não há o que atualizar.
  if (error && (await erroDeFunction(error, "")).message === "Nenhum calendário conectado.") return;
  toast.error(`A reunião foi ${feito}, mas o calendário conectado não foi atualizado.`, {
    action: { label: "Tentar de novo", onClick: () => void espelharNoCalendario(id, feito) },
  });
}

export function useAppointments(inicio: string, fim: string) {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  const instanceId = useId();

  // A IA, o Cal.com e o resto da equipe também marcam: a semana na tela acompanha.
  useEffect(() => {
    if (!orgId) return;
    const channel = supabase
      .channel(`appointments:${orgId}:${instanceId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "appointments", filter: `org_id=eq.${orgId}` },
        () => queryClient.invalidateQueries({ queryKey: [CHAVE, orgId] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
      // Sem o canal, a Agenda não fica sabendo das mudanças: marcada, ela é lida de novo
      // quando a tela volta.
      void queryClient.invalidateQueries({ queryKey: [CHAVE, orgId], refetchType: "none" });
    };
  }, [orgId, queryClient, instanceId]);

  return useQuery({
    queryKey: [CHAVE, orgId, inicio, fim],
    enabled: !!orgId,
    // Lê de novo ao montar só se ficou marcada (o app não deixa nada velho sozinho).
    refetchOnMount: true,
    queryFn: async (): Promise<Appointment[]> => {
      const { data, error } = await supabase.from("appointments")
        .select("*, contacts(first_name, last_name, whatsapp_phone)")
        .eq("org_id", orgId!).gte("starts_at", inicio).lt("starts_at", fim).order("starts_at");
      if (error) throw error;
      return (data ?? []) as unknown as Appointment[];
    },
  });
}

export interface EntradaReuniao {
  id?: string;
  title: string;
  contact_id: string | null;
  deal_id?: string | null;
  owner_id: string | null;
  starts_at: string;
  duration_minutes: number;
  description?: string | null;
  location?: string | null;
}

export function useSaveAppointment() {
  const orgId = useOrgId();
  const { user } = useAuth();
  const { data: org } = useOrganization();
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async (input: EntradaReuniao): Promise<Appointment> => {
      if (!orgId) throw new Error("Organização não carregada.");
      const inicio = new Date(input.starts_at);
      if (Number.isNaN(inicio.getTime())) throw new Error("Informe data e hora válidas.");
      const fim = new Date(inicio.getTime() + input.duration_minutes * 60_000);
      const campos = {
        title: input.title.trim(), contact_id: input.contact_id, deal_id: input.deal_id ?? null, owner_id: input.owner_id,
        starts_at: inicio.toISOString(), ends_at: fim.toISOString(), description: input.description?.trim() || null, location: input.location?.trim() || null,
        // Fuso da organização (o mesmo da política da IA e dos lembretes), não o do navegador.
        timezone: (org as { timezone?: string } | null | undefined)?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo",
        calendar_sync_status: input.owner_id ? "pending" : "none",
      };
      const q = input.id
        ? supabase.from("appointments").update(campos).eq("id", input.id).select("*").single()
        : supabase.from("appointments").insert({ org_id: orgId, source: "manual", created_by: user?.id ?? null, ...campos }).select("*").single();
      const { data, error } = await q;
      if (error) {
        if (error.code === "23P01") throw new Error("O responsável já tem uma reunião nesse horário.");
        throw error;
      }
      if (data.owner_id) void espelharNoCalendario(data.id, "salva");
      return data as Appointment;
    },
    onSuccess: invalidar,
  });
}

export function useSetAppointmentStatus() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async (input: { id: string; status: AppointmentStatus; reason?: string }) => {
      const campos: Partial<Database["public"]["Tables"]["appointments"]["Update"]> = { status: input.status };
      if (input.status === "cancelled") campos.cancel_reason = input.reason ?? "Cancelada pela equipe";
      if (input.status === "confirmed") campos.confirmed_at = new Date().toISOString();
      if (input.status === "no_show") campos.no_show_marked_at = new Date().toISOString();
      // Marcada como falta por engano: a reunião aconteceu.
      if (input.status === "completed") campos.no_show_marked_at = null;
      const { data, error } = await supabase.from("appointments").update(campos).eq("id", input.id).select("id, owner_id").single();
      if (error) throw error;
      if (data.owner_id && input.status === "cancelled") void espelharNoCalendario(data.id, "cancelada");
    },
    onSuccess: invalidar,
  });
}

/** Apaga de vez uma reunião cancelada (a criada por engano) e o registro dela no histórico. */
export function useDeleteAppointment() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from("appointments").delete().eq("id", id).eq("status", "cancelled").select("id, activity_id");
      if (error) throw error;
      // Sem erro e sem linha: outra pessoa já excluiu, ou a reunião voltou a valer.
      if (!data?.length) throw new Error("Essa reunião não está mais cancelada, ou já foi excluída.");
      // O registro no histórico nasce com a reunião, mas o banco não o apaga junto.
      const registro = data[0].activity_id;
      if (!registro) return;
      const { error: ficou } = await supabase.from("activities").delete().eq("id", registro);
      if (ficou) throw new Error("A reunião foi excluída, mas o registro dela continua no histórico do contato.");
    },
    onSettled: invalidar,
  });
}

// --- Política ---------------------------------------------------------------------

export function useSchedulingPolicy() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["scheduling-policy", orgId],
    enabled: !!orgId,
    queryFn: async (): Promise<SchedulingPolicy | null> => {
      const { data, error } = await supabase.from("scheduling_policies").select("*").eq("org_id", orgId!).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useSaveSchedulingPolicy() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<SchedulingPolicy>) => {
      if (!orgId) throw new Error("Organização não carregada.");
      const { error } = await supabase.from("scheduling_policies").upsert({ ...input, org_id: orgId, updated_at: new Date().toISOString() }, { onConflict: "org_id" });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["scheduling-policy", orgId] }),
  });
}

// --- Calendário externo ---------------------------------------------------------

export interface CalendarStatus {
  credentials_ready: boolean;
  integration: { id: string; provider: string; grant_provider: string | null; account_email: string | null; status: string; sync_enabled: boolean; create_meet: boolean; last_synced_at: string | null; last_error: string | null } | null;
}

async function chamarCalendario<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("calendar", { body });
  if (error) throw await erroDeFunction(error, "Falha ao falar com o calendário.");
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export function useCalendarStatus() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["calendar-status", user?.id],
    enabled: !!user,
    queryFn: () => chamarCalendario<CalendarStatus>({ action: "status" }),
  });
}

export function useCalendarAction() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: Record<string, unknown>) => chamarCalendario<{ url?: string }>(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["calendar-status", user?.id] }),
  });
}
