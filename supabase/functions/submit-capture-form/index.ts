// Formulário público de captura: schema (`get`) e envio (`submit`).
//
// Pública (verify_jwt = false) e com service role: o visitante não tem sessão.
// O envio acha ou cria o contato no org do formulário, abre o negócio na etapa alvo,
// grava o rastreamento (UTM, referrer, página) e enfileira as automações de "Formulário enviado".
// Regras dos campos (visibilidade condicional e validação) em _shared/formRules.ts,
// o mesmo arquivo que a página pública usa.
//
// Contra spam (achado EP-2): teto por formulário e por IP antes de gravar, e o
// campo isca `armadilha` (escondido na tela; só robô preenche). O redirect só
// sai se for http(s) (achado EP-7).

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  campoVisivel, normalizarTracking, origemDoTracking, parseCaptureFields, validarValores, type CaptureField,
} from "../_shared/formRules.ts";
import { perfilDaOrigem } from "../_shared/perfilOrigem.ts";
import { TETOS, dentroDosTetos, ipDoPedido, reservarNoBanco } from "../_shared/limite.ts";
import { acharContatoPeloTelefone } from "../_shared/conversa.ts";
import { servir } from "../_shared/distribuicao.ts";
import { linkHttp } from "../_shared/html.ts";
import { LINHAS_POR_EMAIL, acharPorEmail, literalIlike } from "../_shared/literal.ts";
import { nomeDaPessoa } from "../_shared/nomeDaPessoa.ts";
import { comOrigem, type Origem, origemDoFormulario, registrarOrigem, semAOrigem } from "../_shared/origemDoLead.ts";
import { telefonesIguais } from "../_shared/telefone.ts";
import { lerValor } from "../_shared/valor.ts";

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

/** Schema público: sem chaves internas do formulário. */
function schemaPublico(form: Record<string, unknown>, fields: CaptureField[]) {
  return {
    name: form.name,
    fields,
    success_message: form.success_message ?? null,
    redirect_url: linkHttp(form.redirect_url),
    consent_text: form.consent_text ?? null,
    theme: form.theme ?? {},
  };
}

type Linha = Record<string, unknown>;
interface Pessoa {
  primeiro: string;
  sobrenome: string | null;
  email: string;
  telefone: string;
  extras: Linha;
  /** A campanha e a página de onde veio, separadas das respostas. */
  campanha: Origem | null;
}

/** Quem preenche lê esta frase; o motivo de verdade vai para o log. */
const NAO_DEU = "Não foi possível enviar agora. Tente de novo em alguns minutos.";
function falhou(onde: string, motivo: unknown) {
  console.error(`[submit-capture-form] ${onde}: ${motivo instanceof Error ? motivo.message : String(motivo)}`);
  return json({ error: NAO_DEU }, 500);
}

/**
 * Quem preencheu já está no CRM? Primeiro pelo e-mail, depois pelo telefone em
 * qualquer formato: é assim que quem já chamou no WhatsApp não vira um segundo
 * contato. Com o mesmo telefone e outro e-mail podem ser duas pessoas: ficam
 * separadas, e a equipe junta se for uma só.
 */
async function acharContato(admin: SupabaseClient, orgId: string, { email, telefone }: Pessoa): Promise<Linha | null> {
  if (email) {
    // E-mail literal e igualdade conferida: `ana_b@` não pode achar `anaxb@`.
    const { data } = await admin.from("contacts").select("*").eq("org_id", orgId).is("merged_into_id", null)
      .ilike("email", literalIlike(email)).limit(LINHAS_POR_EMAIL);
    const achado = acharPorEmail(data as Linha[] | null, email);
    if (achado) return achado;
  }
  const doTelefone = telefone ? await acharContatoPeloTelefone(admin, orgId, telefone) : null;
  if (!doTelefone) return null;
  const { data } = await admin.from("contacts").select("*").eq("id", doTelefone.id).maybeSingle();
  return data && !(email && data.email) ? data as Linha : null;
}

/** O que o formulário trouxe e o cadastro ainda não tem. O que a equipe já escreveu não muda. */
function oQueFalta(contato: Linha, p: Pessoa): Linha {
  const extras = { ...((contato.custom_fields as Linha | null) ?? {}) };
  for (const [chave, valor] of Object.entries(p.extras)) if (valor !== "" || !(chave in extras)) extras[chave] = valor;
  return {
    custom_fields: extras,
    ...(p.email && !contato.email ? { email: p.email } : {}),
    ...(p.telefone && !contato.phone && !telefonesIguais(p.telefone, contato.whatsapp_phone as string | null) ? { phone: p.telefone } : {}),
    ...(nomeDaPessoa(contato).completo ? {} : { first_name: p.primeiro, last_name: p.sobrenome }),
  };
}

async function completarContato(admin: SupabaseClient, contato: Linha, p: Pessoa): Promise<Linha> {
  const mudancas = oQueFalta(contato, p);
  const { data, error } = await admin.from("contacts").update(mudancas).eq("id", contato.id).select("*").maybeSingle();
  // O contato existe: sem o complemento, o negócio e o rastreamento entram do mesmo jeito.
  if (error) console.error(`[submit-capture-form] contato não completado: ${error.message}`);
  const atual = (data as Linha | null) ?? contato;
  // Vale a campanha do primeiro contato: a deste envio só entra em quem ainda não tinha nenhuma.
  const entrou = p.campanha && await registrarOrigem(admin, contato.org_id as string, contato.id as string, p.campanha);
  return entrou ? comOrigem(atual, p.campanha) : atual;
}

async function contatoDoEnvio(admin: SupabaseClient, orgId: string, p: Pessoa, origem: string): Promise<Linha> {
  const existente = await acharContato(admin, orgId, p);
  if (existente) return completarContato(admin, existente, p);
  const { data: criado, error } = await admin.from("contacts").insert(comOrigem({
    org_id: orgId,
    first_name: p.primeiro,
    last_name: p.sobrenome,
    email: p.email || null,
    phone: p.telefone || null,
    source: origem,
    custom_fields: p.extras,
  }, p.campanha)).select("*").single();
  if (criado) return criado as Linha;
  // Dois envios da mesma pessoa ao mesmo tempo: o índice único deixa passar um, e o outro completa.
  const vencedor = error?.code === "23505" ? await acharContato(admin, orgId, p) : null;
  if (!vencedor) throw new Error(`contato não criado: ${error?.message}`);
  return completarContato(admin, vencedor, p);
}

/**
 * As automações de "Formulário enviado" deste envio: a que um formulário escolheu roda só nele, e a
 * que nenhum escolheu roda em todos. As de outro gatilho ficam de fora: a de "Novo contato criado" já
 * roda pelo banco, e a de negócio leria o id do contato no lugar do dela.
 */
async function automacoesDoEnvio(admin: SupabaseClient, orgId: string, escolhida: string | null): Promise<string[]> {
  const [ativas, escolhas] = await Promise.all([
    admin.from("automations").select("id").eq("org_id", orgId).eq("is_active", true).eq("trigger->>type", "form_submitted"),
    admin.from("capture_forms").select("automation_id").eq("org_id", orgId).not("automation_id", "is", null),
  ]);
  const erro = ativas.error ?? escolhas.error;
  if (erro) console.error(`[submit-capture-form] automações não lidas: ${erro.message}`);
  const deUmFormulario = new Set(((escolhas.data ?? []) as Linha[]).map((f) => f.automation_id));
  return ((ativas.data ?? []) as Linha[]).map((a) => a.id as string)
    .filter((id) => id === escolhida || (!escolhas.error && !deUmFormulario.has(id)));
}

servir(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const body = await req.json().catch(() => ({}));
    const action = body?.action as string | undefined;
    const slug = typeof body?.slug === "string" ? body.slug.trim() : "";
    if (!slug) return json({ error: "Slug do formulário não informado." }, 400);

    const { data: form, error: formErr } = await admin
      .from("capture_forms")
      .select("id, org_id, name, fields, is_active, target_pipeline_id, target_stage_id, automation_id, source_default, success_message, redirect_url, consent_text, theme")
      .eq("slug", slug)
      .maybeSingle();
    if (formErr) return falhou("formulário não lido", formErr.message);
    if (!form || !form.is_active) {
      return json({ error: "Formulário não encontrado ou inativo." }, 404);
    }

    const fields = parseCaptureFields(form.fields);

    if (action === "get") {
      return json(schemaPublico(form as Record<string, unknown>, fields));
    }

    if (action === "submit") {
      // Isca preenchida: robô. Responde o mesmo sucesso, sem gravar nada e
      // sem redirecionar, para ele não perceber que foi barrado.
      const isca = body?.armadilha;
      if (isca !== undefined && isca !== null && String(isca).trim() !== "") {
        return json({ ok: true, redirect_url: null, success_message: form.success_message ?? null });
      }

      const values = (body?.values ?? {}) as Record<string, unknown>;
      const tracking = normalizarTracking(body?.tracking);

      // Campos ocultos gravam o valor fixo, ignorando o que o navegador mandou.
      for (const f of fields) if (f.type === "hidden") values[f.key] = f.value ?? "";

      const erro = validarValores(fields, values);
      if (erro) return json({ error: erro }, 400);

      const strOf = (key: string): string => {
        const v = values[key];
        return v === undefined || v === null ? "" : String(v).trim();
      };

      const emailField = fields.find((f) => f.type === "email" || f.key === "email");
      const phoneField = fields.find((f) => f.type === "phone" || f.key === "phone");
      const nameField = fields.find((f) => f.key === "name") ?? fields.find((f) => f.type === "text");

      const email = emailField ? strOf(emailField.key) : "";
      const phone = phoneField ? strOf(phoneField.key) : "";
      const fullName = nameField ? strOf(nameField.key) : "";
      if (!fullName) return json({ error: "Informe o nome." }, 400);
      if (!email && !phone) return json({ error: "Informe o e-mail ou o telefone." }, 400);

      const [firstName, ...rest] = fullName.split(/\s+/);
      const lastName = rest.join(" ") || null;

      // Campos extras viram custom_fields (só os visíveis; checkbox vira booleano).
      const reservedKeys = new Set([emailField?.key, phoneField?.key, nameField?.key].filter(Boolean) as string[]);
      const customFields: Record<string, unknown> = {};
      for (const field of fields) {
        if (reservedKeys.has(field.key)) continue;
        if (!campoVisivel(field, values) && field.type !== "hidden") continue;
        const v = strOf(field.key);
        if (field.type === "checkbox") customFields[field.key] = v === "true";
        // O que não é número já foi recusado em validarValores.
        else if (field.type === "number") customFields[field.key] = lerValor(v) ?? "";
        else customFields[field.key] = v;
      }

      const source = origemDoTracking(tracking, form.source_default as string | null);

      // Tetos logo antes de gravar (envio inválido não gasta vaga): o do IP
      // primeiro, para o pedido que ele recusa não gastar a vaga do
      // formulário (senão um script só trancaria o formulário por uma hora).
      const formId = form.id as string;
      const teto = await dentroDosTetos(
        [TETOS.formIp(formId, ipDoPedido(req)), TETOS.formHora(formId)],
        reservarNoBanco(admin),
      );
      if (!teto.ok) return json({ error: teto.erro }, teto.status);

      const contact = await contatoDoEnvio(admin, form.org_id as string, {
        primeiro: firstName || fullName, sobrenome: lastName, email, telefone: phone,
        extras: semAOrigem(customFields), campanha: origemDoFormulario(tracking, customFields),
      }, source);

      // Etapa alvo: a do perfil da origem; senão a configurada no formulário; senão
      // a primeira do funil configurado ou do padrão.
      const perfil = await perfilDaOrigem(admin, form.org_id as string, source);
      let stageId: string | null = perfil?.initial_stage_id ?? form.target_stage_id;
      if (!stageId) {
        let pipelineId = form.target_pipeline_id;
        if (!pipelineId) {
          const { data: pipeline } = await admin
            .from("pipelines").select("id").eq("org_id", form.org_id)
            .order("is_default", { ascending: false }).order("created_at", { ascending: true })
            .limit(1).maybeSingle();
          pipelineId = pipeline?.id ?? null;
        }
        if (pipelineId) {
          const { data: stage } = await admin
            .from("pipeline_stages").select("id").eq("pipeline_id", pipelineId)
            .order("order", { ascending: true }).limit(1).maybeSingle();
          stageId = stage?.id ?? null;
        }
      }

      // Regra da casa: um negócio ABERTO por contato. Lead que preenche de novo
      // (ou dois envios ao mesmo tempo) reaproveita o negócio em vez de abrir outro.
      const { data: aberto } = await admin.from("deals").select("id").eq("org_id", form.org_id).eq("contact_id", contact.id).eq("status", "open").order("created_at", { ascending: false }).limit(1).maybeSingle();
      let deal = aberto;
      if (!deal) {
        const { data: novoDeal, error: dealErr } = await admin
          .from("deals")
          .insert({ org_id: form.org_id, contact_id: contact.id, title: fullName, stage_id: stageId })
          .select("id")
          .single();
        if (dealErr) return falhou("negócio não criado", dealErr.message);
        deal = novoDeal;
      }

      // Rastreamento do envio (relatório por formulário e por origem).
      await admin.from("tracking_events").insert({
        org_id: form.org_id,
        contact_id: contact.id,
        visitor_id: typeof body?.visitor_id === "string" ? body.visitor_id.slice(0, 80) : null,
        event_type: "form_submitted",
        page_url: tracking.page_url ?? null,
        meta: { form_id: form.id, form_slug: slug, deal_id: deal.id, source, ...tracking },
      });
      await admin.rpc("registrar_envio_formulario", { p_form: form.id });

      const automacoes = await automacoesDoEnvio(admin, form.org_id as string, form.automation_id as string | null);
      if (automacoes.length) {
        const trigger_data = {
          ...contact,
          contact_id: contact.id,
          deal_id: deal.id,
          form_id: form.id,
          source_event: "capture_form",
          tracking,
        };
        const { error: errFila } = await admin.from("automation_logs")
          .insert(automacoes.map((automation_id) => ({ org_id: form.org_id, automation_id, status: "queued", trigger_data })));
        if (errFila) console.error(`[submit-capture-form] automações fora da fila: ${errFila.message}`);
      }

      return json({ ok: true, redirect_url: linkHttp(form.redirect_url), success_message: form.success_message ?? null });
    }

    return json({ error: "Ação inválida. Use 'get' ou 'submit'." }, 400);
  } catch (err) {
    return falhou("envio interrompido", err);
  }
});
