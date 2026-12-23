// Gera e envia a resposta da IA numa conversa.
//
// Chamada quando o cliente termina de escrever (_shared/respostaDaIA.ts) e, para quem
// ficou sem resposta, pela ia-retomada. Lê tudo o que está sem resposta, monta o
// contexto (personalidade, base de conhecimento, funil, agenda), chama o modelo e manda
// pela conta em que a conversa entrou (_shared/entrega.ts).
//
// O provedor de IA é escolhido pela fila de _shared/ai.ts: a chave da Anthropic
// da empresa primeiro (Claude Haiku 5.5); sem ela, ou se ela falhar, a IA da
// plataforma. O system prompt pede resposta direta, sem raciocínio no corpo.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  carregarFunil,
  garantirNegocioAberto,
  moverNegocio,
  registrarNotaIA,
  type EtapaDoFunil,
} from "../_shared/negocio.ts";
import { chamarIA, ErroIA, type FerramentaIA } from "../_shared/ai.ts";
import { gerarAudioDaResposta, resolverChaveElevenLabs } from "../_shared/audio.ts";
import { chamadaInterna, naoAutorizado } from "../_shared/seguranca.ts";
import { dentroDoHorario } from "../_shared/horario.ts";
import { instrucaoDaOrigem, perfilDaOrigem } from "../_shared/perfilOrigem.ts";
import { contaDaConversa, instrucaoDaConta } from "../_shared/canal.ts";
import { COLUNAS_DO_ENVIO, enviarNaConversa, type ConversaParaEnvio } from "../_shared/entrega.ts";
import { FERRAMENTAS_CONHECIMENTO, blocoDeVerdade, buscarConhecimento, carregarFatosCanonicos, registrarDuvida } from "../_shared/conhecimento.ts";
import {
  acaoAuditada, carregarPolitica, executarFerramentaAgenda, FERRAMENTAS_AGENDA, fusoDaOrg, instrucaoAgenda,
} from "../_shared/agenda.ts";
import { blocoDoLead, lerMemoria } from "../_shared/leadState.ts";
import { nomeDaPessoa } from "../_shared/nomeDaPessoa.ts";
import { chamarAIA, passarParaAEquipe } from "../_shared/respostaDaIA.ts";
import { depoisDaResposta } from "../_shared/segundoPlano.ts";
import { cortar } from "../_shared/cortar.ts";
import { servir } from "../_shared/distribuicao.ts";
import { viaValor } from "../_shared/telemetria.ts";
import { semTelefone } from "../_shared/telefone.ts";
import {
  comPalavra, conversaParaIA, deuCerto, esperaAntesDeEnviar, ferramentaDaEquipe, INSTRUCAO_DA_EQUIPE, semResposta, type MensagemDoHistorico,
} from "./turno.ts";

/** Frases em que a IA promete voltar com a informação (vira pendência na base de conhecimento). */
const PROMETE_CONFIRMAR = /(vou|irei|vamos|deixa eu|preciso)\s+(confirmar|verificar|checar|consultar|conferir)[^.!?]{0,40}(equipe|time|pessoal|respons[aá]vel)|(confirmo|verifico|consulto|confiro)\s+com\s+(a\s+)?(equipe|time)|n[aã]o\s+(encontrei|tenho)\s+(essa|esta|a)\s+informa[cç][aã]o/i;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Detecção de intenção de compra (Parte 6 do Sprint 10A), gravada pela tela de IA. */
interface PurchaseIntentRules {
  keywords?: string[];
  notify?: boolean;
  move_to_stage_id?: string | null;
  take_over?: boolean;
}

/** Regras da tela de IA (ai_messaging_config.human_trigger_rules). */
interface TriggerRules {
  keywords?: string[];
  negative_sentiment?: boolean;
  purchase_intent?: PurchaseIntentRules;
}

/** Ações da IA no funil (ai_messaging_config.funnel_actions), gravadas pela tela de IA. */
interface FunnelActions {
  enabled?: boolean;
  /** auto = move sozinha; suggest = só registra a sugestão e avisa o responsável. */
  mode?: "auto" | "suggest";
  /** Vazio = qualquer etapa do funil. */
  allowed_stage_ids?: string[];
}

/** Normaliza para comparar nome de etapa dito pelo modelo com o cadastrado. */
function chave(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

const COLUNAS_DA_CONVERSA = `${COLUNAS_DO_ENVIO}, status, assigned_to, contact_id, deal_id, channel_contact_name, aguardando_desde, ia_desde`;

interface Conversa extends ConversaParaEnvio {
  status: string;
  assigned_to: string | null;
  contact_id: string | null;
  deal_id: string | null;
  channel_contact_name: string | null;
  aguardando_desde: string | null;
  ia_desde: string | null;
}

interface Contato {
  first_name: string | null;
  last_name: string | null;
  source: string | null;
  client_memory: unknown;
}

/** Como a equipe conhece o cliente: o nome do cadastro, o do canal ou o telefone. */
function nomeDoCliente(conversa: Conversa, contato: Contato | null): string | null {
  const cadastro = [contato?.first_name, contato?.last_name].filter(Boolean).join(" ").trim();
  return cadastro || conversa.channel_contact_name || (semTelefone(conversa.phone_number) ? null : conversa.phone_number);
}

/** O negócio aberto da conversa ou, sem ele, o mais recente do contato. */
async function negocioAberto(admin: SupabaseClient, conversa: Conversa): Promise<{ id: string; stage_id: string | null } | null> {
  if (conversa.deal_id) {
    const { data } = await admin.from("deals").select("id, stage_id")
      .eq("id", conversa.deal_id).eq("org_id", conversa.org_id).eq("status", "open").maybeSingle();
    if (data) return data;
  }
  if (!conversa.contact_id) return null;
  const { data } = await admin.from("deals").select("id, stage_id")
    .eq("org_id", conversa.org_id).eq("contact_id", conversa.contact_id).eq("status", "open")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data;
}

/** Avisa quem cuida da conversa ou, sem responsável, os administradores. */
async function avisar(admin: SupabaseClient, conversa: Conversa, aviso: { tipo: string; titulo: string; corpo: string; de: string; id: string }) {
  const dados = {
    p_org: conversa.org_id, p_event_type: aviso.tipo, p_title: aviso.titulo, p_body: aviso.corpo, p_entity_type: aviso.de, p_entity_id: aviso.id,
  };
  const { error } = conversa.assigned_to
    ? await admin.rpc("create_notification", { ...dados, p_user: conversa.assigned_to })
    : await admin.rpc("notify_org_admins", dados);
  if (error) console.error(`[ai-reply] aviso "${aviso.titulo}" não enviado: ${error.message}`);
}

servir(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Só os webhooks do próprio projeto chamam, com a service role. Sem essa
  // trava, qualquer um com o id de uma conversa fazia a IA responder nela.
  if (!chamadaInterna(req)) return naoAutorizado();

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { conversation_id, recomeco } = await req.json().catch(() => ({}));
    if (!conversation_id) return json({ error: "Informe conversation_id." }, 400);

    const { data: lida } = await admin.from("conversations").select(COLUNAS_DA_CONVERSA).eq("id", conversation_id).maybeSingle();
    const conversation = lida as unknown as Conversa | null;
    if (!conversation) return json({ error: "Conversa não encontrada" }, 404);

    // A IA só responde quando está ativa na conversa.
    if (conversation.status !== "ai_active") return json({ skipped: "IA não está ativa nesta conversa" });

    const { data: config } = await admin
      .from("ai_messaging_config")
      .select("*")
      .eq("org_id", conversation.org_id)
      .maybeSingle();
    if (!config || !config.is_active) return json({ skipped: "IA desativada para a organização" });

    // O número define a abordagem: cada conta de canal pode desligar a IA e
    // ter regras e modo de funil próprios (ver _shared/canal.ts).
    const contaDoCanal = conversation.is_demo ? null : await contaDaConversa(admin, conversation);
    if (contaDoCanal && !contaDoCanal.ai_enabled) {
      return json({ skipped: `IA desligada no canal "${contaDoCanal.label}"` });
    }

    // Horário de atendimento: fora dele a IA fica em silêncio, em qualquer canal.
    // Quando ele abre, a ia-retomada responde quem ficou esperando.
    const { data: org } = await admin
      .from("organizations")
      .select("timezone")
      .eq("id", conversation.org_id)
      .maybeSingle();
    const timezone = (org?.timezone as string) || "America/Sao_Paulo";

    if (!dentroDoHorario(config.working_hours, timezone)) {
      return json({ skipped: "fora do horário de atendimento", timezone });
    }

    // Janela de contexto: últimas N mensagens (não notas internas), em ordem.
    const [{ data: history }, { data: contatoLido }, { count: respostasDaIA }] = await Promise.all([
      admin.from("conversation_messages")
        .select("id, direction, content, type, status, is_from_ai, sent_at, anuncio")
        .eq("conversation_id", conversation_id).eq("is_internal_note", false)
        .order("sent_at", { ascending: false }).order("id", { ascending: false })
        .limit(config.context_window_size ?? 20),
      conversation.contact_id
        ? admin.from("contacts").select("first_name, last_name, source, client_memory").eq("id", conversation.contact_id).maybeSingle()
        : Promise.resolve({ data: null }),
      // Desde que a IA assumiu: contadas só na janela acima, um limite de 15 nunca chegava.
      admin.from("conversation_messages").select("id", { count: "exact", head: true })
        .eq("conversation_id", conversation_id).eq("direction", "outbound").eq("is_from_ai", true).neq("status", "failed")
        .gte("sent_at", conversation.ia_desde ?? "-infinity"),
    ]);
    const ordered = ((history ?? []) as MensagemDoHistorico[]).slice().reverse();
    const contato = contatoLido as Contato | null;
    const nome = nomeDoCliente(conversation, contato);
    // Para falar com ele, só o nome de verdade: o telefone no lugar do nome viraria "Oi, 5511...".
    const nomeParaFalar = nomeDaPessoa(contato).completo || nomeDaPessoa({ first_name: conversation.channel_contact_name }).completo || null;

    // O que ainda está sem resposta. Vazio: a equipe ou a própria IA já respondeu.
    const pendentes = semResposta(ordered, conversation.aguardando_desde);
    const lastInbound = pendentes.at(-1);
    if (!lastInbound) return json({ skipped: "ninguém espera resposta" });

    // Perfil por origem do lead (IA > Por origem): instrução extra e modo do funil.
    const perfilOrigem = await perfilDaOrigem(admin, conversation.org_id, contato?.source ?? null, conversation.channel);

    // Quando a conversa vai para a equipe, o cliente continua esperando: por isso a
    // situação muda antes da mensagem que avisa.
    const equipeAssume = (motivo: string) =>
      passarParaAEquipe(admin, {
        id: conversation.id, orgId: conversation.org_id, contactId: conversation.contact_id, dealId: conversation.deal_id,
        isDemo: conversation.is_demo === true,
      }, motivo);

    const rules = (config.human_trigger_rules ?? {}) as TriggerRules;
    const recado = (config.fallback_message as string | null)?.trim() || "";
    const limite = Number(config.max_ai_turns_before_human ?? 0);
    const pedido = comPalavra(pendentes, rules.keywords);
    if (pedido || (limite > 0 && (respostasDaIA ?? 0) >= limite)) {
      await equipeAssume(pedido
        ? `O cliente pediu atendimento humano: "${cortar(pedido.content!, 160)}"`
        : `Limite de ${limite} respostas da IA atingido.`);
      // Sem o recado, a IA para de responder e nada explica o silêncio ao cliente.
      const envio = recado ? await enviarNaConversa(admin, conversation, { texto: recado, is_from_ai: true }) : null;
      return json({ escalated: true, fallback_enviado: envio?.ok === true });
    }

    // Intenção de compra: a IA segue na conversa, mas a equipe é avisada e o negócio
    // pode mudar de etapa. Uma vez por mensagem do cliente, mesmo que a IA tente de novo.
    const intentRules = rules.purchase_intent;
    const intencao = comPalavra(pendentes, intentRules?.keywords);
    if (intencao && intentRules) {
      const trecho = intencao.content!;
      const acao = {
        orgId: conversation.org_id, conversationId: conversation.id, contactId: conversation.contact_id, sourceMessageId: intencao.id,
      };
      await acaoAuditada(admin, acao, "intencao_de_compra", {}, async () => {
        await registrarNotaIA(admin, {
          orgId: conversation.org_id,
          contactId: conversation.contact_id,
          dealId: conversation.deal_id,
          titulo: "IA detectou intenção de compra",
          corpo: `"${cortar(trecho, 200)}"`,
          isDemo: conversation.is_demo === true,
        });

        if (intentRules.notify !== false) {
          // O cliente que repete "quero comprar" não vira um aviso por mensagem.
          const { data: recente } = await admin
            .from("notifications")
            .select("id")
            .eq("org_id", conversation.org_id)
            .eq("type", "intencao_compra")
            .eq("entity_id", conversation.id)
            .gte("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString())
            .limit(1);
          if (!recente?.length) {
            await avisar(admin, conversation, {
              tipo: "intencao_compra",
              titulo: "Intenção de compra detectada",
              corpo: `${nome ?? "O cliente"} demonstrou intenção de compra na conversa: "${cortar(trecho, 120)}"`,
              de: "conversation",
              id: conversation.id,
            });
          }
        }

        if (intentRules.move_to_stage_id) {
          let alvo = await negocioAberto(admin, conversation);
          // Contato sem negócio nenhum: cria agora, em vez de descartar o sinal mais
          // forte que a conversa deu. `respeitarConfig: false` porque aqui não é "toda
          // conversa vira negócio": é intenção de compra declarada.
          if (!alvo && conversation.contact_id) {
            const novoId = await garantirNegocioAberto(
              admin, conversation.org_id, conversation.contact_id, `Intenção de compra: ${nome ?? "contato"}`, { respeitarConfig: false },
            );
            if (novoId) {
              const { data } = await admin.from("deals").select("id, stage_id").eq("id", novoId).maybeSingle();
              alvo = data;
              conversation.deal_id = novoId;
              await admin.from("conversations").update({ deal_id: novoId }).eq("id", conversation.id);
            }
          }
          if (alvo && alvo.stage_id !== intentRules.move_to_stage_id) {
            // A etapa precisa ser da mesma empresa: a configuração pode ter ficado
            // órfã depois de refazer o funil.
            const { data: stage } = await admin
              .from("pipeline_stages")
              .select("id")
              .eq("id", intentRules.move_to_stage_id)
              .eq("org_id", conversation.org_id)
              .maybeSingle();
            if (stage) await moverNegocio(admin, alvo.id, stage.id, "ia", `Intenção de compra: "${cortar(trecho, 120)}"`);
          }
        }
        return { ok: true, resultado: { ok: true } };
      });

      // A empresa escolheu que uma pessoa continue daqui: sai sem resposta da IA.
      if (intentRules.take_over) {
        await equipeAssume("O cliente mostrou intenção de compra.");
        return json({ purchase_intent: true, taken_over: true });
      }
    }

    // Base de conhecimento. Produtos NÃO entram mais no prompt (Parte 12):
    // o modelo consulta o catálogo pela ferramenta buscar_produtos quando
    // precisa — prompt menor e catálogo de qualquer tamanho.
    // Base de conhecimento (B10): só os fatos canônicos entram no prompt. FAQs,
    // objeções e documentos são recuperados sob demanda pela ferramenta
    // buscar_conhecimento (busca híbrida full-text + trigram).
    const [fatos, calcom, politicaAgenda, fusoOrg] = await Promise.all([
      carregarFatosCanonicos(admin, conversation.org_id),
      admin.from("integration_configs").select("config, is_active").eq("org_id", conversation.org_id).eq("provider", "calcom").maybeSingle(),
      carregarPolitica(admin, conversation.org_id),
      fusoDaOrg(admin, conversation.org_id),
    ]);
    // Memória do lead (B12): o que a análise pós-conversa já extraiu entra como pista, nunca como fato.
    const memoriaDoLead = blocoDoLead(lerMemoria(contato?.client_memory), nomeParaFalar);
    // Agenda nativa (B11): quando ligada, a IA consulta horários e marca/remarca/cancela
    // com evidência literal; o link do Cal.com vira fallback quando a agenda está desligada.
    const agendaLigada = politicaAgenda.ai_enabled;

    // Link de agendamento (Parte 11): entra como conhecimento — a IA oferece
    // quando o cliente quer marcar uma reunião.
    const schedulingLink = calcom.data?.is_active
      ? ((calcom.data.config as { scheduling_link?: string } | null)?.scheduling_link ?? "").trim()
      : "";

    // Ações no funil: a IA enxerga as etapas e pode mover o negócio pela
    // ferramenta mover_etapa. A decisão é do modelo, com base na conversa; a
    // configuração diz se pode, para onde e se move ou só sugere.
    const funnelActions = { ...((config.funnel_actions ?? {}) as FunnelActions) };
    if (perfilOrigem && perfilOrigem.funnel_mode !== "inherit") funnelActions.mode = perfilOrigem.funnel_mode;
    // A conta (número) vence a origem: é ela que define a abordagem.
    if (contaDoCanal && contaDoCanal.ai_funnel_mode !== "inherit") funnelActions.mode = contaDoCanal.ai_funnel_mode;
    const funilLigado = funnelActions.enabled !== false;
    let negocioDaConversa: { id: string; stage_id: string | null } | null = null;
    let etapasDoFunil: EtapaDoFunil[] = [];
    if (funilLigado) {
      negocioDaConversa = await negocioAberto(admin, conversation);
      etapasDoFunil = await carregarFunil(admin, conversation.org_id, negocioDaConversa?.stage_id ?? null);
    }
    const permitidas = new Set(funnelActions.allowed_stage_ids ?? []);
    const etapasPermitidas = etapasDoFunil.filter((e) => permitidas.size === 0 || permitidas.has(e.id));
    const etapaAtual = etapasDoFunil.find((e) => e.id === negocioDaConversa?.stage_id);
    const instrucaoFunil = funilLigado && etapasPermitidas.length > 0
      ? [
        "",
        "Funil de vendas (etapas em ordem): " + etapasDoFunil.map((e, i) => `${i + 1}. ${e.name}`).join("; ") + ".",
        etapaAtual ? `O negócio deste cliente está na etapa "${etapaAtual.name}".` : "O cliente ainda não tem negócio em etapa definida.",
        "REGRA DO FUNIL: antes de escrever a resposta, avalie se a última mensagem do cliente muda a etapa do negócio. Sinais de avanço: pediu proposta, orçamento ou contrato; disse que quer comprar, fechar ou assinar; marcou reunião; confirmou interesse. Sinais de recuo: desistiu, escolheu outro fornecedor, pediu para não falar mais. Havendo um desses sinais, chame a ferramenta mover_etapa com a etapa mais adequada (para 'quero fechar' ou 'manda o contrato', a etapa mais adiantada da lista) e um motivo curto, e só depois responda.",
        funnelActions.mode === "suggest"
          ? "A ferramenta só registra uma sugestão: a equipe decide. Nunca diga ao cliente que a etapa mudou."
          : "Mova no máximo uma vez por mensagem e nunca comente a etapa com o cliente.",
        permitidas.size > 0 ? "Etapas que você pode usar: " + etapasPermitidas.map((e) => e.name).join(", ") + "." : "",
      ].join("\n")
      : "";

    const knowledge = [
      config.system_prompt?.trim() || "",
      "",
      `Você é ${config.agent_name}, atendente virtual. Tom: ${config.agent_tone}. Objetivo: ${config.agent_objective}.`,
      "Responda em português do Brasil, de forma direta e útil. Não invente informações que não estejam na base de conhecimento.",
      "",
      blocoDeVerdade(fatos),
      "\nQuando o cliente levantar uma objeção (preço, prazo, concorrente, dúvida se vale a pena), use buscar_conhecimento com a objeção para achar como a empresa orienta contornar.",
      "\nQuando o cliente perguntar sobre produtos, preços ou o que vendemos, use a ferramenta buscar_produtos para consultar o catálogo antes de responder. Não invente produtos nem preços. Respeite a disponibilidade devolvida pela ferramenta: nunca prometa entrega de item ESGOTADO — diga que está sem estoque, ofereça avisar quando repor e sugira alternativa disponível.",
      agendaLigada ? instrucaoAgenda(politicaAgenda, fusoOrg) : schedulingLink ? `\nPara agendar uma reunião, envie este link ao cliente: ${schedulingLink}` : "",
      instrucaoFunil,
      instrucaoDaOrigem(perfilOrigem),
      instrucaoDaConta(contaDoCanal),
      memoriaDoLead,
      INSTRUCAO_DA_EQUIPE,
      "",
      "Responda apenas com a mensagem final ao cliente, sem raciocínio nem meta-comentário.",
    ]
      .filter(Boolean)
      .join("\n");

    // Ferramenta de catálogo (Parte 12): o modelo busca produtos sob demanda
    // em vez de receber o catálogo inteiro no prompt.
    const tools: FerramentaIA[] = [
      ...FERRAMENTAS_CONHECIMENTO,
      ferramentaDaEquipe(rules.negative_sentiment === true),
      {
        name: "buscar_produtos",
        description:
          "Busca produtos do catálogo por nome, categoria ou características. Use sempre que o cliente perguntar sobre produtos, preços ou o que a empresa vende.",
        parameters: {
          type: "object",
          properties: {
            query: { type: "string", description: "O que o cliente está procurando" },
            limit: { type: "number", description: "Máximo de resultados (padrão: 5)" },
          },
          required: ["query"],
        },
      },
    ];

    if (agendaLigada) tools.push(...FERRAMENTAS_AGENDA);

    if (instrucaoFunil) {
      tools.push({
        name: "mover_etapa",
        description:
          "Move o negócio deste cliente para outra etapa do funil de vendas quando a conversa mostra que ele avançou ou recuou. Informe a etapa pelo nome exato e um motivo curto.",
        parameters: {
          type: "object",
          properties: {
            etapa: { type: "string", description: "Nome exato da etapa de destino" },
            motivo: { type: "string", description: "Por que o negócio deve ir para essa etapa, em uma frase" },
          },
          required: ["etapa", "motivo"],
        },
      });
    }

    let movimentoFeito = false;
    const moverEtapaPelaIA = async (args: Record<string, unknown>): Promise<string> => {
      const pedida = chave(String(args.etapa ?? ""));
      const motivo = cortar(String(args.motivo ?? ""), 300).trim() || null;
      const destino = etapasPermitidas.find((e) => chave(e.name) === pedida)
        ?? etapasPermitidas.find((e) => chave(e.name).includes(pedida) || pedida.includes(chave(e.name)));
      if (!destino) return `Etapa não encontrada. Use uma destas: ${etapasPermitidas.map((e) => e.name).join(", ")}.`;
      if (movimentoFeito) return "O negócio já foi movido nesta mensagem. Siga a conversa.";

      let dealId = negocioDaConversa?.id ?? null;
      if (!dealId && conversation.contact_id) {
        dealId = await garantirNegocioAberto(
          admin, conversation.org_id, conversation.contact_id, nome ?? "Negócio", { respeitarConfig: false },
        );
        if (dealId) await admin.from("conversations").update({ deal_id: dealId }).eq("id", conversation.id);
      }
      if (!dealId) return "Este cliente não tem negócio aberto. Siga a conversa normalmente.";
      if (negocioDaConversa?.stage_id === destino.id) return `O negócio já está em "${destino.name}".`;

      movimentoFeito = true;
      if (funnelActions.mode === "suggest") {
        await registrarNotaIA(admin, {
          orgId: conversation.org_id, contactId: conversation.contact_id, dealId,
          titulo: `IA sugeriu mover para ${destino.name}`,
          corpo: motivo ?? "Sem motivo informado.",
          isDemo: conversation.is_demo === true,
        });
        await avisar(admin, conversation, {
          tipo: "sugestao_etapa",
          titulo: `IA sugere mover para ${destino.name}`,
          corpo: cortar(`${nome ?? "Cliente"}: ${motivo ?? ""}`, 200),
          de: "deal",
          id: dealId,
        });
        return `Sugestão registrada para a equipe: mover para "${destino.name}". Não diga ao cliente que a etapa mudou.`;
      }

      const moveu = await moverNegocio(admin, dealId, destino.id, "ia", motivo);
      if (!moveu) return "Não foi possível mover agora. Siga a conversa normalmente.";
      negocioDaConversa = { id: dealId, stage_id: destino.id };
      return `Negócio movido para "${destino.name}". Não comente a etapa com o cliente; apenas continue a conversa.`;
    };

    let duvidaRegistrada = false;
    let motivoDaEquipe: string | null = null;
    // Reunião marcada ou desmarcada: o cliente precisa saber, mesmo que escreva mais.
    let mexeuNaAgenda = false;
    const executarFerramenta = async (ferramenta: string, args: Record<string, unknown>): Promise<string> => {
      if (ferramenta === "mover_etapa") return moverEtapaPelaIA(args);
      if (ferramenta === "buscar_conhecimento") return buscarConhecimento(admin, conversation.org_id, args);
      if (ferramenta === "passar_para_a_equipe") {
        motivoDaEquipe = cortar(String(args.motivo ?? "").trim(), 300) || "O cliente pediu uma pessoa.";
        return recado
          ? `Combinado: uma pessoa vai continuar. Responda ao cliente exatamente com esta mensagem: ${recado}`
          : "Combinado: uma pessoa vai continuar. Avise o cliente em uma frase curta, sem prometer horário.";
      }
      if (["consultar_disponibilidade", "agendar_reuniao", "remarcar_reuniao", "cancelar_reuniao"].includes(ferramenta)) {
        const resultado = await executarFerramentaAgenda(admin, {
          orgId: conversation.org_id, conversationId: conversation.id, contactId: conversation.contact_id ?? null, dealId: conversation.deal_id ?? null,
          sourceMessageId: lastInbound.id,
          mensagensDoLead: ordered.filter((m) => m.direction === "inbound" && m.content).map((m) => m.content as string),
          nomeContato: nomeParaFalar ?? "cliente",
        }, ferramenta, args);
        mexeuNaAgenda ||= ferramenta !== "consultar_disponibilidade" && deuCerto(resultado);
        return resultado;
      }
      if (ferramenta === "registrar_duvida") {
        duvidaRegistrada = true;
        return registrarDuvida(admin, { orgId: conversation.org_id, conversationId: conversation.id, contactId: conversation.contact_id ?? null }, args);
      }
      if (ferramenta !== "buscar_produtos") return "Ferramenta desconhecida.";
      // Vírgulas e parênteses quebrariam a sintaxe do filtro `or` do PostgREST.
      const query = String(args.query ?? "").replace(/[,()]/g, " ").trim();
      const limit = Math.min(10, Math.max(1, Number(args.limit) || 5));

      let q = admin
        .from("products")
        .select("name, description, price, currency, custom_fields, track_stock, stock_quantity, stock_minimum_alert")
        .eq("org_id", conversation.org_id)
        .eq("is_active", true)
        .limit(limit);
      if (query) q = q.or(`name.ilike.%${query}%,description.ilike.%${query}%`);

      const { data: encontrados, error } = await q;
      if (error) return "Não foi possível consultar o catálogo agora.";
      if (!encontrados || encontrados.length === 0) {
        return query
          ? `Nenhum produto encontrado para "${query}". Diga ao cliente que vai verificar com a equipe.`
          : "Nenhum produto ativo no catálogo.";
      }
      /**
       * Disponibilidade em palavras, não em número cru.
       *
       * A IA vendia produto esgotado com naturalidade: a ferramenta devolvia
       * nome, descrição e preço, e o controle de estoque do CRM não chegava até
       * ela. Agora chega — como rótulo, porque a quantidade exata é dado interno
       * e não precisa ir para a conversa do cliente.
       *
       * Produto sem `track_stock` não ganha rótulo: quem não controla estoque
       * (serviço, consultoria) não deve ouvir a IA falando em unidades.
       */
      const disponibilidade = (p: Record<string, unknown>): string | undefined => {
        if (!p.track_stock) return undefined;
        const qtd = Number(p.stock_quantity ?? 0);
        const minimo = Number(p.stock_minimum_alert ?? 0);
        if (qtd <= 0) return "ESGOTADO";
        if (minimo > 0 && qtd <= minimo) return "últimas unidades";
        return "disponível";
      };

      const semEstoque = encontrados.some(
        (p) => disponibilidade(p as Record<string, unknown>) === "ESGOTADO",
      );

      return JSON.stringify({
        produtos: encontrados.map((p) => ({
          nome: p.name,
          descricao: p.description ?? undefined,
          preco: new Intl.NumberFormat("pt-BR", { style: "currency", currency: (p.currency as string) ?? "BRL" }).format(Number(p.price ?? 0)),
          disponibilidade: disponibilidade(p as Record<string, unknown>),
        })),
        instrucao: semEstoque
          ? "Há item ESGOTADO na lista. NAO prometa prazo nem venda desse item: diga que está sem estoque no momento, ofereça avisar quando chegar e sugira uma alternativa disponível, se houver."
          : undefined,
      });
    };

    const { texto } = await chamarIA({
      organizacao: { admin, orgId: conversation.org_id },
      tarefa: "chat",
      maxTokens: 1024,
      system: knowledge,
      messages: conversaParaIA(ordered),
      tools,
      executarFerramenta,
    });
    const reply = texto.trim() || (motivoDaEquipe ? recado : "");
    if (!reply && !motivoDaEquipe) return json({ skipped: "IA não gerou resposta" });

    // Rede de segurança: a IA prometeu confirmar com a equipe mas não chamou
    // registrar_duvida. A promessa ao cliente precisa virar pendência sempre.
    if (!duvidaRegistrada && PROMETE_CONFIRMAR.test(reply) && lastInbound.content) {
      await registrarDuvida(admin, { orgId: conversation.org_id, conversationId: conversation.id, contactId: conversation.contact_id ?? null }, {
        pergunta: String(lastInbound.content), contexto: `Registrada automaticamente: a IA respondeu "${cortar(reply, 200)}"`,
      });
    }

    // Voz da agente: responde em áudio quando configurado. No modo padrão
    // ('reply_to_audio') só espelha o cliente: se ele mandou áudio, recebe áudio.
    const querVoz =
      config.voice_enabled === true &&
      (config.voice_response_mode === "always" || lastInbound.type === "audio");
    // Conversa de demonstração não manda nada: gerar o áudio só queimaria crédito do
    // ElevenLabs. O recado de transferência também vai em texto.
    const voz = querVoz && reply && !motivoDaEquipe && conversation.is_demo !== true
      ? await gerarAudioDaResposta(reply, (config.voice_id as string | null) ?? "", await resolverChaveElevenLabs(admin, conversation.org_id))
      : null;

    const espera = esperaAntesDeEnviar({
      digitando: Number(config.response_delay_ms ?? 0),
      intervalo: Number(config.cooldown_ms ?? 0),
      ultimaResposta: ordered.filter((m) => m.is_from_ai).at(-1)?.sent_at,
      agora: Date.now(),
    });
    if (espera > 0) await new Promise((r) => setTimeout(r, espera));

    // Enquanto a IA pensava, alguém pode ter assumido ou o cliente pode ter escrito
    // mais. Aí a rodada da mensagem nova responde tudo junto.
    const lidas = new Set(ordered.map((m) => m.id));
    const [{ data: agora }, { data: maisNova }, { data: daIA }] = await Promise.all([
      admin.from("conversations").select("status, aguardando_desde").eq("id", conversation_id).maybeSingle(),
      admin.from("conversation_messages").select("id").eq("conversation_id", conversation_id).eq("direction", "inbound")
        .order("sent_at", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle(),
      // Só o que caberia na leitura lá de cima: a nota interna e a que ficou fora da janela não contam.
      admin.from("conversation_messages").select("id").eq("conversation_id", conversation_id).eq("direction", "outbound")
        .eq("is_from_ai", true).eq("is_internal_note", false).neq("status", "failed").gt("sent_at", ordered[0].sent_at),
    ]);
    if (agora?.status !== "ai_active") return json({ skipped: "alguém da equipe assumiu a conversa" });
    // A rodada da mensagem anterior respondeu enquanto esta pensava. Esta não sabe o que ela
    // disse: tentaria marcar de novo a reunião que ela marcou e diria que o horário está ocupado.
    // Recomeça uma vez só; se acontecer de novo, a conversa continua na fila da ia-retomada.
    if ((daIA ?? []).some((m) => !lidas.has(m.id))) {
      if (recomeco === true) return json({ skipped: "outra resposta saiu antes, de novo: a conversa continua na fila" });
      await depoisDaResposta(chamarAIA(conversation.id, true));
      return json({ skipped: "outra resposta saiu antes: esta recomeça, lendo o que ela disse" });
    }
    if (!agora.aguardando_desde) return json({ skipped: "a mensagem já foi respondida" });
    if (maisNova?.id !== lastInbound.id && !mexeuNaAgenda && !motivoDaEquipe) {
      return json({ skipped: "o cliente escreveu mais: a próxima resposta junta tudo" });
    }

    if (motivoDaEquipe) await equipeAssume(motivoDaEquipe);
    const envio = reply ? await enviarNaConversa(admin, conversation, { texto: reply, voz, is_from_ai: true }) : null;

    // O banco entende a resposta como resposta a tudo. O que o cliente escreveu enquanto ela
    // era escrita e enviada a IA não leu: ele continua esperando desde a primeira dessas.
    if (envio?.ok) {
      const { data: recebidas } = await admin.from("conversation_messages").select("id, sent_at")
        .eq("conversation_id", conversation_id).eq("direction", "inbound").gte("sent_at", pendentes[0].sent_at).order("sent_at").order("id");
      const naoLida = (recebidas ?? []).find((m) => !lidas.has(m.id));
      if (naoLida) {
        await admin.from("conversations").update({ aguardando_desde: naoLida.sent_at }).eq("id", conversation_id).is("aguardando_desde", null);
      }
    }

    // Momento de valor da telemetria: a atendente respondeu o cliente. Conversa de
    // demonstração não conta (a entrega é simulada), nem a entrega que falhou.
    if (envio?.ok && conversation.is_demo !== true) await viaValor('ia_respondeu');

    // Análise pós-conversa (B12): roda depois de responder, sem segurar a resposta.
    // A própria function decide se é a 1ª mensagem ou múltiplo de N.
    await depoisDaResposta(fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/analyze-conversation`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
      body: JSON.stringify({ conversation_id: conversation.id }),
    }));

    if (envio && !envio.ok) return json({ error: envio.motivo, message_id: envio.mensagemId }, 502);
    return json({
      ok: true, replied: reply, como_audio: envio?.comoAudio === true, purchase_intent: !!intencao, moved: movimentoFeito,
      ...(motivoDaEquipe ? { escalated: true } : {}),
    });
  } catch (err) {
    if (err instanceof ErroIA) return json({ error: err.publico }, err.status);
    return json({ error: err instanceof Error ? err.message : "Erro inesperado" }, 500);
  }
});
