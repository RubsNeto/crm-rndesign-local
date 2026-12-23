import { useEffect, useId } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import type { Database } from "@/integrations/supabase/types";

export type Notification = Database["public"]["Tables"]["notifications"]["Row"];
export type NotificationPreference =
  Database["public"]["Tables"]["notification_preferences"]["Row"];
type NovaPreferencia = Database["public"]["Tables"]["notification_preferences"]["Insert"];

/** Últimas notificações do usuário logado (mais recentes primeiro). */
export function useNotifications(limit = 30) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["notifications", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<Notification[]> => {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return data ?? [];
    },
  });
}

/**
 * Assina realtime das notificações do usuário e invalida a query a cada
 * INSERT/UPDATE. Chame uma vez, num componente sempre montado: a casca
 * (CascaLayout). O sino aparece em dois lugares e não assina.
 */
export function useNotificationsRealtime() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const instanceId = useId();

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`notifications:${user.id}:${instanceId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        () => queryClient.invalidateQueries({ queryKey: ["notifications", user.id] }),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, queryClient, instanceId]);
}

export function useMarkNotificationRead() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications", user?.id] }),
  });
}

export function useMarkAllNotificationsRead() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Usuário não carregado.");
      const { error } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("user_id", user.id)
        .eq("is_read", false);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications", user?.id] }),
  });
}

/** Preferências de canal por tipo de evento, do usuário logado. */
export function useNotificationPreferences() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["notification-preferences", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<NotificationPreference[]> => {
      const { data, error } = await supabase
        .from("notification_preferences")
        .select("*")
        .eq("user_id", user!.id);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export type ChannelPrefs = {
  channel_in_app: boolean;
  channel_email: boolean;
  channel_whatsapp: boolean;
};

/** Sem linha no banco, o aviso chega só no app (o padrão das colunas). */
export const CANAIS_PADRAO: ChannelPrefs = { channel_in_app: true, channel_email: false, channel_whatsapp: false };

/**
 * Liga ou desliga um canal de um aviso. Grava só o canal tocado (os outros ficam como estão no
 * banco), um toque de cada vez, na ordem: dois toques seguidos não se sobrescrevem. O interruptor
 * muda na hora e volta se não gravar.
 */
export function useSaveNotificationPreference() {
  const { user } = useAuth();
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  const chave = ["notification-preferences", user?.id];

  const mostrar = (eventType: string, canal: keyof ChannelPrefs, valor: boolean) =>
    queryClient.setQueryData<NotificationPreference[]>(chave, (lista = []) =>
      lista.some((p) => p.event_type === eventType)
        ? lista.map((p) => (p.event_type === eventType ? { ...p, [canal]: valor } : p))
        : [...lista, { id: `novo-${eventType}`, org_id: orgId ?? "", user_id: user?.id ?? "", event_type: eventType, ...CANAIS_PADRAO, [canal]: valor }],
    );

  return useMutation({
    mutationKey: chave,
    // A fila: o toque seguinte só vai ao banco depois do anterior.
    scope: { id: "notification-preferences" },
    mutationFn: async (input: { eventType: string; canal: keyof ChannelPrefs; valor: boolean }) => {
      if (!user || !orgId) throw new Error("Sessão não carregada.");
      const linha: NovaPreferencia = { org_id: orgId, user_id: user.id, event_type: input.eventType };
      linha[input.canal] = input.valor;
      const { error } = await supabase
        .from("notification_preferences")
        .upsert(linha, { onConflict: "user_id,org_id,event_type" });
      if (error) throw error;
    },
    onMutate: async ({ eventType, canal, valor }) => {
      await queryClient.cancelQueries({ queryKey: chave });
      mostrar(eventType, canal, valor);
    },
    onError: (_erro, { eventType, canal, valor }) => { mostrar(eventType, canal, !valor); },
    // Só o último da fila relê: antes disso, a leitura desfaria na tela o que ainda vai gravar.
    onSettled: () => (queryClient.isMutating({ mutationKey: chave }) > 1 ? undefined : queryClient.invalidateQueries({ queryKey: chave })),
  });
}
