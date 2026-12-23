// O que a tela da Voz diz quando o ElevenLabs recusa a chave, e o agente que o CRM cria lá.
import assert from "node:assert/strict";
import { corpoDoAgente, elevenFetch, ErroVoz } from "./voz.ts";

const CRED = { elevenKey: "sk_teste", twilioSid: "AC0", twilioToken: "t" };

async function erroDoElevenLabs(status: number, corpo: string): Promise<ErroVoz> {
  const original = globalThis.fetch;
  globalThis.fetch = () => Promise.resolve(new Response(corpo, { status }));
  try {
    await elevenFetch(CRED, null, "/v1/convai/agents/create", { method: "POST" });
  } catch (e) {
    assert.ok(e instanceof ErroVoz);
    return e;
  } finally {
    globalThis.fetch = original;
  }
  throw new Error("devia ter recusado");
}

Deno.test("chave errada: volta com 400, e a tela não mostra o texto cru de lá", async () => {
  const e = await erroDoElevenLabs(400, '{"detail":{"status":"invalid_api_key","message":"Invalid API key"}}');
  assert.equal(e.message, "A chave do ElevenLabs foi recusada. Salve uma chave válida e tente de novo.");
});

Deno.test("chave restrita: diz o que liberar, em vez de pedir outra chave", async () => {
  const e = await erroDoElevenLabs(401, '{"detail":{"status":"missing_permissions","message":"The API key you used is missing the permission convai_write to execute this operation."}}');
  assert.match(e.message, /edite a chave e libere .*ElevenAgents/);
});

Deno.test("outro erro continua dizendo o que o ElevenLabs respondeu", async () => {
  const e = await erroDoElevenLabs(422, '{"detail":{"message":"voice_id not found"}}');
  assert.equal(e.message, "ElevenLabs respondeu 422: voice_id not found");
});

Deno.test("a fala do agente tem folga para o raciocínio do modelo", () => {
  const corpo = corpoDoAgente({
    nome: "Ana", prompt: "p", firstMessage: "Oi", voiceId: null, language: "pt", maxDuration: 300, tools: [], webhookUrl: "https://x/f", orgId: "o", secret: "s",
  });
  assert.ok(corpo.conversation_config.agent.prompt.max_tokens >= 4096);
});
