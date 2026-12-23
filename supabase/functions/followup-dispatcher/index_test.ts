// deno test --allow-env --allow-read supabase/functions/followup-dispatcher/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";

const chamar = await carregarFunction(() => import("./index.ts"));
const ORG = "org-1";
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

/** Uma empresa com a etapa da vez para uma conversa, num número da Evolution. */
function cenario(etapa: Linha) {
  let reservou = false;
  return usarBanco({
    followup_configs: [{ org_id: ORG, is_active: true, org: { timezone: "America/Sao_Paulo", ai_messaging_config: { working_hours: null, agent_name: "Lia" } } }],
    followup_steps: [{
      id: "e1", org_id: ORG, message_template: "Oi {{nome}}, segue a tabela.", media_type: null, media_path: null, media_url: null, media_filename: null,
      template_name: null, template_language: null, template_variables: [], ...etapa,
    }],
    followup_executions: [{ id: "x1", org_id: ORG, status: "pending", motivo: null }],
    conversations: [{
      id: "v1", org_id: ORG, provider: "evolution", phone_number: "5511987654321", channel: "whatsapp", provider_conversation_id: null,
      channel_account_id: "a1", is_demo: false, assigned_to: null, contact: { first_name: "Ana", last_name: null, email: null, telefone: null, company: null },
    }],
    channel_accounts: [{
      id: "a1", org_id: ORG, provider: "evolution", channel: "whatsapp", role: "ambos", is_active: true, created_at: "2026-01-01T00:00:00Z",
      evolution: { instance_name: "loja", server_url: "https://evolution.exemplo.com.br", api_key: "chave", is_active: true },
    }],
  }, {
    rpcs: {
      internal_cron_secret: () => "segredo",
      reservar_followups: () => {
        const vez = reservou ? [] : [{ execucao: "x1", conversa: "v1", etapa: "e1", texto_livre: true }];
        reservou = true;
        return vez;
      },
      registrar_envio_do_crm: () => null,
    },
    rede: (url) => (url.includes("/storage/v1/object/sign/") ? json({ signedURL: "/object/sign/assinado" }) : json({ key: { id: "wa-1" } })),
  });
}
const rodar = () => chamar({}, { "x-cron-secret": "segredo" });
const enderecos = (banco: ReturnType<typeof cenario>) => banco.foraDoBanco.map((p) => p.url);

Deno.test("o anexo da pasta da empresa sai junto com a mensagem", async () => {
  const banco = cenario({ media_type: "document", media_path: `${ORG}/followup/e1/tabela.pdf`, media_filename: "tabela.pdf" });
  const r = await rodar();
  assert.deepEqual(r.corpo, { ok: true, enviadas: 1, falharam: 0 }, JSON.stringify(banco.tabelas.followup_executions));
  assert.ok(enderecos(banco).some((u) => u.includes(`/object/sign/whatsapp-media/${ORG}/followup/e1/tabela.pdf`)));
});

Deno.test("o caminho de outra empresa não é assinado nem enviado, e a etapa fica com o motivo", async () => {
  const banco = cenario({ media_type: "document", media_path: "org-2/audio/conversa.ogg" });
  const r = await rodar();
  assert.deepEqual(r.corpo, { ok: true, enviadas: 0, falharam: 1 });
  assert.deepEqual(enderecos(banco), []);
  assert.equal(banco.tabelas.followup_executions[0].motivo, "O arquivo desta etapa não foi encontrado. Anexe de novo.");
});
