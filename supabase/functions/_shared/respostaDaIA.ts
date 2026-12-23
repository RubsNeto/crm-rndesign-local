// Quando a IA responde e quando ela passa a conversa para a equipe. Vale igual para
// os três provedores.
//
// No WhatsApp ninguém escreve um parágrafo: escreve em pedaços ("Quero saber" /
// "o preço do plano"). Respondendo cada pedaço, a IA mandava uma resposta por
// mensagem, cada uma cega para a outra. Por isso cada mensagem recebida espera
// uns segundos e só a última responde, lendo todas.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { ambiente } from "./ambiente.ts";
import { registrarNotaIA } from "./negocio.ts";

/** Quanto esperar depois de cada mensagem. Ajustável por AI_DEBOUNCE_MS, sem publicar de novo. */
const ESPERA_PADRAO_MS = 8000;
const MENSAGENS_CONFERIDAS = 30;

export interface MensagemRecente {
  id: string;
  direction: string;
  content: string | null;
  is_internal_note: boolean | null;
  origem: string | null;
}

/**
 * Esta mensagem é a que responde? Recebe as mais novas primeiro.
 *
 * Só a última recebida responde, e só se há texto a ler: o dela ou o de outra
 * que veio logo antes e ficou sem resposta (texto seguido de uma foto sem
 * legenda). A IA não enxerga foto nem documento, e responder no vácuo é pior que
 * ficar calada.
 */
export function deveResponder(recentes: MensagemRecente[], mensagemId: string): boolean {
  const conversa = recentes.filter((m) => !m.is_internal_note);
  const ultima = conversa.find((m) => m.direction === "inbound");
  if (!ultima || ultima.id !== mensagemId) return false;
  if (ultima.content?.trim()) return true;
  for (const m of conversa) {
    if (m.direction === "inbound") {
      if (m.content?.trim()) return true;
      continue;
    }
    // Saudação automática do WhatsApp não é resposta. Pessoa respondendo por fora
    // também tem origem, mas aí a conversa já saiu da IA.
    if (!m.origem) return false;
  }
  return false;
}

export interface PortasDaResposta {
  esperar(ms: number): Promise<unknown>;
  chamarIA(conversaId: string): Promise<unknown>;
  esperaMs: number;
  agora(): number;
}

export interface FalhaDaIA {
  /** O código da resposta; 0 quando ela nem veio. */
  status: number;
  /** O que dizer à equipe. */
  motivo: string;
}
const SEM_RESPOSTA = "A IA não conseguiu responder.";

/** A frase que a function devolve para a pessoa ler, ou a genérica. */
function motivoDaFalha(corpo: string): string {
  try {
    const { error } = JSON.parse(corpo) as { error?: unknown };
    return typeof error === "string" && error.trim() ? error : SEM_RESPOSTA;
  } catch {
    return SEM_RESPOSTA;
  }
}

/**
 * Pede a resposta da IA nesta conversa. Devolve a falha, que também vai para o log: a ia-retomada
 * tenta de novo. `recomeco` é a rodada que a própria ai-reply pede; ela não pede outra.
 */
export async function chamarAIA(conversaId: string, recomeco = false): Promise<FalhaDaIA | null> {
  const chave = ambiente("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  try {
    const resp = await fetch(`${ambiente("SUPABASE_URL")}/functions/v1/ai-reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${chave}`, apikey: chave },
      body: JSON.stringify({ conversation_id: conversaId, ...(recomeco ? { recomeco } : {}) }),
    });
    const corpo = await resp.text();
    if (resp.ok) return null;
    console.error(`[ia] ${conversaId} sem resposta (${resp.status}): ${corpo.slice(0, 200)}`);
    return { status: resp.status, motivo: motivoDaFalha(corpo) };
  } catch (e) {
    console.error(`[ia] resposta não pedida: ${e instanceof Error ? e.message : e}`);
    return { status: 0, motivo: SEM_RESPOSTA };
  }
}

const portasReais = (): PortasDaResposta => ({
  esperar: (ms) => new Promise((pronto) => setTimeout(pronto, ms)),
  chamarIA: (conversaId) => chamarAIA(conversaId),
  esperaMs: Number(ambiente("AI_DEBOUNCE_MS") ?? ESPERA_PADRAO_MS),
  agora: () => Date.now(),
});

/**
 * Chama a IA quando a pessoa termina de escrever. `chegouEm` é a hora em que a
 * mensagem chegou: o tempo gasto baixando e transcrevendo um áudio já conta.
 */
export async function responderComIA(
  admin: SupabaseClient, conversaId: string, mensagemId: string, chegouEm: Date, portas = portasReais(),
): Promise<void> {
  const falta = portas.esperaMs - (portas.agora() - chegouEm.getTime());
  if (falta > 0) await portas.esperar(falta);

  const [{ data: conversa }, { data: recentes }] = await Promise.all([
    admin.from("conversations").select("status").eq("id", conversaId).maybeSingle(),
    admin.from("conversation_messages").select("id, direction, content, is_internal_note, origem")
      .eq("conversation_id", conversaId)
      .order("sent_at", { ascending: false }).order("id", { ascending: false })
      .limit(MENSAGENS_CONFERIDAS),
  ]);
  // Neste intervalo alguém da equipe pode ter assumido a conversa.
  if (conversa?.status !== "ai_active") return;
  if (deveResponder((recentes ?? []) as MensagemRecente[], mensagemId)) await portas.chamarIA(conversaId);
}

/**
 * A conversa sai da IA e alguém da equipe é avisado, com o motivo. Falso quando ela já
 * não estava com a IA. Lança se o banco falhar: sem a troca, a IA continuaria nela.
 */
export async function passarParaAEquipe(
  admin: SupabaseClient,
  conversa: { id: string; orgId: string; contactId: string | null; dealId: string | null; isDemo?: boolean },
  motivo: string,
): Promise<boolean> {
  const { data: passou, error } = await admin.rpc("passar_para_a_equipe", { p_conversa: conversa.id, p_motivo: motivo });
  if (error) throw new Error(`a conversa não passou para a equipe: ${error.message}`);
  if (passou !== true) return false;
  await registrarNotaIA(admin, {
    orgId: conversa.orgId, contactId: conversa.contactId, dealId: conversa.dealId, isDemo: conversa.isDemo,
    titulo: "IA transferiu a conversa para a equipe", corpo: motivo,
  });
  return true;
}
