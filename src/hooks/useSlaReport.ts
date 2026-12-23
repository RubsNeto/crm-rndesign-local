import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import type { ReportFilters } from "@/hooks/useReports";
import { conversationName } from "@/lib/nomeDaConversa";
import { todasAsLinhas, type RespostaDePagina } from "@/lib/paginas";

export interface SlaBreachRow {
  id: string;
  name: string;
  channel: string | null;
  created_at: string;
  first_response_minutes: number | null;
  assigned_to: string | null;
}

export interface SlaAverage {
  key: string;
  avgMinutes: number;
  count: number;
}

export interface SlaReport {
  /** Conversas do período com primeira resposta registrada. */
  answered: number;
  avgFirstResponseMinutes: number | null;
  /** % de conversas do período que não violaram o SLA. */
  withinRate: number | null;
  totalConsidered: number;
  byAgent: SlaAverage[];
  byChannel: SlaAverage[];
  /** Quantas conversas passaram do prazo. */
  breachCount: number;
  /** As mais recentes delas, para a lista. */
  breaches: SlaBreachRow[];
}

/** A lista do cartão é para abrir os casos de agora, não um histórico. */
const VIOLACOES_NA_LISTA = 50;

interface Linha {
  id: string;
  channel: string | null;
  assigned_to: string | null;
  created_at: string;
  first_response_minutes: number | null;
  sla_breached: boolean;
}

/**
 * Relatório de SLA (Parte 8 do Sprint 10A), calculado sobre o log gravado
 * pelos triggers em conversations: tempo médio de primeira resposta por
 * agente e canal, taxa dentro do SLA e a lista das violações.
 */
export function useSlaReport(filters: ReportFilters) {
  const orgId = useOrgId();

  return useQuery({
    queryKey: ["sla-report", orgId, filters],
    enabled: !!orgId,
    // O período do painel é o dos dias de Brasília (o mesmo filtro o dia todo) e as
    // conversas mudam em outras telas: relê a cada visita, como o resto do painel.
    staleTime: 0,
    refetchOnMount: "always",
    // Trocar o filtro mantém o cartão na tela até o número novo chegar.
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<SlaReport> => {
      const rows = await todasAsLinhas<Linha>((de, ate) => {
        let query = supabase
          .from("conversations")
          .select("id, channel, assigned_to, created_at, first_response_minutes, sla_breached")
          .eq("org_id", orgId!)
          .gte("created_at", filters.from)
          .lte("created_at", filters.to);
        if (filters.channel) query = query.eq("channel", filters.channel);
        if (filters.ownerId) query = query.eq("assigned_to", filters.ownerId);
        return query.order("id").range(de, ate) as unknown as RespostaDePagina<Linha>;
      });

      const answeredRows = rows.filter((r) => r.first_response_minutes !== null);
      const avg = (values: number[]) =>
        values.length ? Math.round(values.reduce((s, v) => s + v, 0) / values.length) : null;

      const groupAvg = (keyOf: (r: Linha) => string | null): SlaAverage[] => {
        const groups = new Map<string, number[]>();
        for (const r of answeredRows) {
          const key = keyOf(r);
          if (!key) continue;
          const list = groups.get(key) ?? [];
          list.push(r.first_response_minutes!);
          groups.set(key, list);
        }
        return [...groups.entries()]
          .map(([key, values]) => ({ key, avgMinutes: avg(values) ?? 0, count: values.length }))
          .sort((a, b) => a.avgMinutes - b.avgMinutes);
      };

      const violadas = rows.filter((r) => r.sla_breached);
      const naLista = violadas.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, VIOLACOES_NA_LISTA);
      const nomes = new Map<string, string>();
      if (naLista.length > 0) {
        const { data, error } = await supabase
          .from("conversations")
          .select("id, channel, phone_number, channel_contact_name, contact:contacts(first_name, last_name)")
          .in("id", naLista.map((r) => r.id));
        if (error) throw error;
        for (const c of data ?? []) nomes.set(c.id, conversationName(c));
      }

      return {
        answered: answeredRows.length,
        avgFirstResponseMinutes: avg(answeredRows.map((r) => r.first_response_minutes!)),
        withinRate: rows.length ? Math.round(((rows.length - violadas.length) / rows.length) * 100) : null,
        totalConsidered: rows.length,
        byAgent: groupAvg((r) => r.assigned_to),
        byChannel: groupAvg((r) => r.channel ?? "whatsapp"),
        breachCount: violadas.length,
        breaches: naLista.map((r) => ({
          id: r.id,
          name: nomes.get(r.id) ?? "Conversa removida",
          channel: r.channel,
          created_at: r.created_at,
          first_response_minutes: r.first_response_minutes,
          assigned_to: r.assigned_to,
        })),
      };
    },
  });
}
