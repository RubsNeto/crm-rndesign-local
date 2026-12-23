// Abordagem ativa pela IA: primeira mensagem de WhatsApp para um contato que
// ainda não conversou com a empresa (lead de formulário, importação, cadastro).
//
// Quem chama é o automation-dispatcher (ação "ai_outreach"), com o segredo
// interno. O fluxo:
//  1. contato com telefone, IA ligada, canal de WhatsApp conectado;
//  2. sem conversa anterior com mensagens (quem já falou não é "abordado");
//  3. Evolution: a IA escreve o texto de abertura e ele sai na hora, ou fica
//     agendado para a próxima abertura do horário de atendimento;
//     Meta e Zernio: a Meta só aceita modelo aprovado para iniciar conversa,
//     então sai o modelo configurado em IA > Abordagem ativa;
//  4. conversa criada com a IA (se ela atende neste número): a resposta do lead cai
//     no webhook do canal, casa por telefone e a IA continua a partir dali;
//  5. tudo fica na linha do tempo: mensagem enviada e anotação da IA.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { formatarQuando } from "../_shared/agenda.ts";
import { chamarIA, ErroIA } from "../_shared/ai.ts";
import { chamadaInterna, naoAutorizado } from "../_shared/seguranca.ts";
import { dentroDoHorario, proximaAbertura } from "../_shared/horario.ts";
import { obterOuCriarConversa, quemAtende } from "../_shared/conversa.ts";
import { enviarModeloNaConversa, enviarNaConversa, type ConversaParaEnvio } from "../_shared/entrega.ts";
import { garantirNegocioAberto, registrarNotaIA } from "../_shared/negocio.ts";
import { nomeDaPessoa } from "../_shared/nomeDaPessoa.ts";
import { perfilDaOrigem } from "../_shared/perfilOrigem.ts";
import { telefoneParaEnvio, variantesDoTelefone } from "../_shared/telefone.ts";
import { modeloPara, prepararModelo, type ModeloPronto } from "../_shared/templateWhatsapp.ts";
import { valoresDaPessoa } from "../_shared/textoComVariaveis.ts";
import { variaveisDaAbordagem } from "../_shared/variaveisDoModelo.ts";
import { carregarConta, contaParaAbordagem, type ContaCanal } from "../_shared/canal.ts";
import { cortar } from "../_shared/cortar.ts";
import { servir } from "../_shared/distribuicao.ts";

const MAX_TOKENS_ABERTURA = 400;

const INSTRUCAO_PADRAO =
  "Apresente-se, diga que recebeu o contato dele, mostre que sabe do que ele precisa e faça uma pergunta curta para começar a conversa.";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

interface OutreachConfig {
  instruction?: string;
  template_name?: string | null;
  template_language?: string | null;
  /** De onde sai cada variável do modelo, na ordem. */
  template_variables?: unknown;
  /** O jeito antigo: só "nome" e "empresa". */
  template_params?: unknown;
}

servir(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204 });
  if (!chamadaInterna(req)) return naoAutorizado();

  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => ({}));
    const orgId = String(body.org_id ?? "");
    const contactId = String(body.contact_id ?? "");
    const dealIdPedido = body.deal_id ? String(body.deal_id) : null;
    const instrucaoDaAcao = String(body.instruction ?? "").trim();
    const origem = cortar(String(body.origem ?? "Abordagem ativa"), 120);
    // Número escolhido na ação da automação ("Pelo número"); vazio = regra geral.
    const contaPedida = body.channel_account_id ? String(body.channel_account_id) : null;
    if (!orgId || !contactId) return json({ error: "Informe org_id e contact_id." }, 400);

    // 1. Contato, IA e canal.
    const { data: contact } = await admin
      .from("contacts")
      .select("id, first_name, last_name, phone, whatsapp_phone, email, source, custom_fields, is_demo, merged_into_id, company:companies(name)")
      .eq("id", contactId).eq("org_id", orgId).maybeSingle();
    if (!contact) return json({ error: "Contato não encontrado" }, 404);
    if (contact.is_demo) return json({ skipped: "contato de demonstração" });
    if (contact.merged_into_id) return json({ skipped: "contato mesclado em outro" });

    const telefone = telefoneParaEnvio(contact.whatsapp_phone) ?? telefoneParaEnvio(contact.phone);
    if (!telefone) return json({ error: "Contato sem telefone de WhatsApp" }, 422);

    const { data: config } = await admin
      .from("ai_messaging_config")
      .select("is_active, agent_name, agent_tone, agent_objective, system_prompt, working_hours, outreach")
      .eq("org_id", orgId).maybeSingle();
    if (!config || !config.is_active) return json({ error: "Atendimento por IA desativado nesta organização" }, 422);
    const outreachBase = (config.outreach ?? {}) as OutreachConfig;
    // Perfil da origem do lead vence o geral quando preenchido. O modelo dela vem com as
    // próprias variáveis: as do modelo geral podem não caber nele.
    const perfilOrigem = await perfilDaOrigem(admin, orgId, contact.source as string | null, "whatsapp");
    const modeloDaOrigem = perfilOrigem?.outreach_template_name?.trim();
    const outreach: OutreachConfig = {
      ...outreachBase,
      instruction: perfilOrigem?.outreach_instruction?.trim() || outreachBase.instruction,
      ...(modeloDaOrigem ? {
        template_name: modeloDaOrigem,
        template_language: perfilOrigem!.outreach_template_language || outreachBase.template_language,
        ...(perfilOrigem!.outreach_template_variables ? { template_variables: perfilOrigem!.outreach_template_variables } : {}),
      } : {}),
    };

    // Só uma conta de papel "ativo" (ou "ambos") inicia conversa: o número
    // define a abordagem, e um número passivo nunca prospecta (ver _shared/canal.ts).
    // A automação pode apontar o número; sem isso vale a ordem geral.
    let canal: ContaCanal | null;
    if (contaPedida) {
      canal = await carregarConta(admin, contaPedida, orgId);
      if (!canal) return json({ error: "O número escolhido na automação não existe mais ou está desligado" }, 422);
      if (canal.channel !== "whatsapp") return json({ error: `A conta "${canal.label}" não é de WhatsApp` }, 422);
      if (canal.role === "passivo") return json({ error: `O número "${canal.label}" tem papel passivo e não inicia conversa` }, 422);
    } else {
      canal = await contaParaAbordagem(admin, orgId);
      if (!canal) return json({ error: "Nenhum número de WhatsApp com papel ativo para abordar leads" }, 422);
    }

    // 2. Quem já conversou não é abordado: a IA responde, não interrompe. Uma
    //    abordagem agendada (fora do horário) também conta: duas automações
    //    mirando o mesmo lead não podem gerar duas aberturas.
    const jaAbordado = async (): Promise<string | null> => {
      // O telefone pode ter uma conversa em cada número da empresa. Conversa
      // num número passivo (suporte, só responde) NÃO impede a abordagem pelo
      // número ativo (decisão de 19/10/2026): é outro contexto. Conversa num
      // número que prospecta, ou sem número gravado (histórico), continua
      // impedindo: o lead já está falando com a área comercial.
      const { data: todas } = await admin
        .from("conversations").select("id, status, channel_account_id, conta:channel_accounts(role)")
        .eq("org_id", orgId).in("phone_number", variantesDoTelefone(telefone));
      const existentes = ((todas ?? []) as unknown as { id: string; status: string; channel_account_id: string | null; conta: { role: string } | null }[])
        .filter((c) => !c.channel_account_id || c.conta?.role !== "passivo");
      if (existentes.length > 0) {
        const { count } = await admin
          .from("conversation_messages").select("id", { count: "exact", head: true })
          .in("conversation_id", existentes.map((c) => c.id)).eq("is_internal_note", false);
        if ((count ?? 0) > 0) return "contato já tem conversa com mensagens";
        if (existentes.every((c) => c.status === "closed")) return "conversa encerrada";
      }
      const { count: agendadas } = await admin
        .from("scheduled_messages").select("id", { count: "exact", head: true })
        .eq("org_id", orgId).eq("contact_id", contactId).eq("status", "pending");
      if ((agendadas ?? 0) > 0) return "abordagem já agendada para este contato";
      return null;
    };
    const motivoPular = await jaAbordado();
    if (motivoPular) return json({ skipped: motivoPular });

    const { data: org } = await admin
      .from("organizations")
      .select("name, timezone, business_description, target_audience, main_problem_solved, brand_tone, ai_prohibitions")
      .eq("id", orgId).maybeSingle();
    const timezone = (org?.timezone as string) || "America/Sao_Paulo";

    const { completo: nome } = nomeDaPessoa(contact);
    const empresa = ((contact.company as { name?: string } | null)?.name ?? "").trim();

    // 3. Texto de abertura.
    let texto: string;
    let modelo: ModeloPronto | null = null;
    if (canal.provider === "evolution") {
      const campos = Object.entries((contact.custom_fields as Record<string, unknown> | null) ?? {})
        .filter(([, v]) => typeof v === "string" && v.trim())
        .map(([k, v]) => `${k}: ${cortar(String(v), 120)}`)
        .slice(0, 8);
      const system = [
        (config.system_prompt as string | null)?.trim() || "",
        `Você é ${config.agent_name}, atendente virtual de ${org?.name ?? "nossa empresa"}. Tom: ${config.agent_tone}. Objetivo: ${config.agent_objective}.`,
        org?.business_description ? `Sobre a empresa: ${org.business_description}` : "",
        org?.ai_prohibitions ? `Nunca: ${org.ai_prohibitions}` : "",
        "",
        "Tarefa: escrever a PRIMEIRA mensagem de WhatsApp para este contato, que ainda não conversou com a empresa.",
        instrucaoDaAcao || (outreach.instruction ?? "").trim() || INSTRUCAO_PADRAO,
        "",
        `Contato: ${nome || "sem nome"}${empresa ? `, da empresa ${empresa}` : ""}. Origem: ${contact.source ?? "cadastro"}.`,
        campos.length ? "O que ele informou:\n" + campos.join("\n") : "",
        "",
        "Regras: português do Brasil, no máximo 3 frases curtas, sem assunto, sem assinatura formal, sem inventar dados. Responda apenas com o texto da mensagem.",
      ].filter(Boolean).join("\n");
      const { texto: gerado } = await chamarIA({
        organizacao: { admin, orgId },
        tarefa: "chat",
        maxTokens: MAX_TOKENS_ABERTURA,
        system,
        messages: [{ role: "user", content: "Escreva a mensagem de abertura." }],
      });
      texto = gerado.trim().replace(/^["“]|["”]$/g, "");
      if (!texto) return json({ error: "A IA não gerou a mensagem de abertura" }, 502);
    } else {
      if (!outreach.template_name) {
        return json({ error: "Pela Meta e pelo Zernio, a primeira mensagem precisa de um modelo aprovado. Escolha um em IA > Abordagem ativa." }, 422);
      }
      const preparar = await prepararModelo(admin, canal, { nome: outreach.template_name, idioma: outreach.template_language || "pt_BR" });
      const pronto = "erro" in preparar ? preparar : modeloPara(preparar, variaveisDaAbordagem(outreach), valoresDaPessoa({
        first_name: contact.first_name, last_name: contact.last_name, email: contact.email, telefone, empresa,
      }));
      if ("erro" in pronto) return json({ error: pronto.erro }, 422);
      modelo = pronto;
      texto = pronto.texto;
    }

    // 4. Negócio e conversa.
    const dealId = dealIdPedido ?? await garantirNegocioAberto(admin, orgId, contactId, nome || telefone);
    if (!contact.whatsapp_phone) {
      // Sem isso a resposta do lead criaria um segundo contato pelo webhook.
      await admin.from("contacts").update({ whatsapp_phone: telefone }).eq("id", contactId).is("whatsapp_phone", null);
    }
    const conversa = await obterOuCriarConversa(
      admin,
      { org_id: orgId, phone_number: telefone, channel: "whatsapp", channel_account_id: canal.id, provider: canal.provider },
      async () => {
        const { data: assignedTo } = await admin.rpc("pick_agent_for_channel", { p_org: orgId, p_channel: "whatsapp" });
        return {
          contact_id: contactId,
          deal_id: dealId,
          provider: canal.provider,
          channel: "whatsapp",
          channel_contact_name: nome || null,
          status: await quemAtende(admin, orgId, canal.id),
          assigned_to: assignedTo ?? null,
          unread_count: 0,
        };
      },
    );
    if (!conversa) return json({ error: "Não foi possível abrir a conversa" }, 500);
    // Reconfere depois de gerar o texto e abrir a conversa: estreita a janela em
    // que duas chamadas simultâneas passariam pela guarda inicial.
    const motivoPularAgora = await jaAbordado();
    if (motivoPularAgora) return json({ skipped: motivoPularAgora, conversation_id: conversa.id });

    // 5. Fora do horário: texto livre espera a próxima abertura. Modelo aprovado
    //    é mensagem de negócio permitida a qualquer hora e sai agora.
    if (!modelo && !dentroDoHorario(config.working_hours, timezone)) {
      const quando = proximaAbertura(config.working_hours, timezone);
      const { error } = await admin.from("scheduled_messages").insert({
        org_id: orgId, contact_id: contactId, conversation_id: conversa.id, deal_id: dealId,
        message: texto, channel: "whatsapp", scheduled_at: quando.toISOString(), status: "pending",
      });
      if (error) return json({ error: `Não foi possível agendar: ${error.message}` }, 500);
      await registrarNotaIA(admin, {
        orgId, contactId, dealId,
        titulo: "IA agendou a abordagem pelo WhatsApp",
        corpo: `${origem}. Sai ${formatarQuando(quando, timezone)} (fora do horário de atendimento).\n\n${texto}`,
      });
      return json({ ok: true, scheduled_at: quando.toISOString(), conversation_id: conversa.id, content: texto });
    }

    // 6. Envio e registro.
    const destino: ConversaParaEnvio = {
      id: conversa.id, org_id: orgId, provider: canal.provider, phone_number: telefone, channel: "whatsapp", channel_account_id: canal.id,
    };
    const envio = modelo
      ? await enviarModeloNaConversa(admin, destino, modelo, { is_from_ai: true })
      : await enviarNaConversa(admin, destino, { texto, is_from_ai: true });

    if (!envio.ok) {
      await registrarNotaIA(admin, {
        orgId, contactId, dealId,
        titulo: "Abordagem pelo WhatsApp falhou",
        corpo: `${origem}. ${envio.motivo ?? "O canal não aceitou o envio."}`,
      });
      return json({ error: envio.motivo ?? "O canal não aceitou o envio", conversation_id: conversa.id }, 502);
    }

    await registrarNotaIA(admin, {
      orgId, contactId, dealId,
      titulo: "IA abordou o lead pelo WhatsApp",
      corpo: `${origem}.\n\n${texto}`,
    });
    return json({ ok: true, sent: true, conversation_id: conversa.id, content: texto, provider: canal.provider });
  } catch (err) {
    if (err instanceof ErroIA) return json({ error: err.publico }, err.status);
    return json({ error: err instanceof Error ? err.message : "Erro inesperado" }, 500);
  }
});
