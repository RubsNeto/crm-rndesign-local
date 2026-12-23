// validate-api-key (supabase/functions/validate-api-key/nucleo.ts, edge-b 3):
// a chave lida pela get_org_api_key só vale se não for vazia nem a marca que
// a delete-api-key deixa no cofre.
import { describe, it, expect } from "vitest";
import {
  chaveConfigurada,
  respostaDaConferencia,
  respostaDaElevenLabs,
  MSG_TESTE_INDISPONIVEL,
  MSG_TESTE_NAO_CONFERIDA,
  SEM_TESTE,
} from "../../supabase/functions/validate-api-key/nucleo";
import type { ConferenciaDaChave } from "../../supabase/functions/_shared/chaveAnthropic";
import { PERMISSOES_DO_ELEVENLABS } from "../../supabase/functions/_shared/chaveElevenLabs";
import { nomeDoCofre, temTeste } from "./servicosDoCofre";

describe("chaveConfigurada", () => {
  it("nulo, vazio ou só espaço: sem chave", () => {
    expect(chaveConfigurada(null)).toBeNull();
    expect(chaveConfigurada(undefined)).toBeNull();
    expect(chaveConfigurada("")).toBeNull();
    expect(chaveConfigurada("   ")).toBeNull();
    expect(chaveConfigurada(42)).toBeNull();
  });

  it("a marca da delete-api-key ({\"apagada\":true}): sem chave", () => {
    expect(chaveConfigurada(JSON.stringify({ apagada: true }))).toBeNull();
    expect(chaveConfigurada(' {"apagada": true} ')).toBeNull();
  });

  it("chave de verdade volta sem espaço nas pontas", () => {
    expect(chaveConfigurada(" sk_live_123 ")).toBe("sk_live_123");
  });

  it("JSON que não é a marca continua sendo chave (ex.: credencial do Bling)", () => {
    const json = JSON.stringify({ client_id: "a", client_secret: "b" });
    expect(chaveConfigurada(json)).toBe(json);
    expect(chaveConfigurada(JSON.stringify({ apagada: false }))).toBe(JSON.stringify({ apagada: false }));
    expect(chaveConfigurada("{não é json")).toBe("{não é json");
  });
});

describe("serviço sem teste e ElevenLabs (INT-8)", () => {
  it("só Anthropic e ElevenLabs têm teste, pelo nome que o cofre guarda", () => {
    expect(["anthropic", "elevenlabs"].every(temTeste)).toBe(true);
    expect(["openai", "resend", "twilio_auth_token", "conexao_1a2b3c4d", "Anthropic"].some(temTeste)).toBe(false);
    expect(temTeste(nomeDoCofre(" ElevenLabs "))).toBe(true);
  });

  it("sem teste, a resposta não diz que a chave é válida", () => {
    expect(SEM_TESTE).toEqual({ status: "error", aviso: "Não dá para testar este serviço aqui. A chave está guardada." });
  });

  it("a chave errada também volta com 400, e a tela diz que ela é inválida em vez de mandar tentar de novo", () => {
    expect(respostaDaElevenLabs(400, '{"detail":{"status":"invalid_api_key","message":"Invalid API key"}}')).toEqual({ status: "invalid" });
    expect(respostaDaElevenLabs(400, '{"detail":"Bad request"}').status).toBe("error");
  });

  it("a chave restrita, que é como ela nasce lá, vale: o aviso diz o que liberar", () => {
    const r = respostaDaElevenLabs(401, '{"detail":{"status":"missing_permissions","message":"The API key you used is missing the permission voices_read to execute this operation."}}');
    expect(r.status).toBe("valid");
    expect(r.aviso).toBe(`A chave do ElevenLabs é restrita. No painel do ElevenLabs, edite a chave e libere ${PERMISSOES_DO_ELEVENLABS}.`);
  });

  it("o plano gratuito bloqueado lá não é chave errada", () => {
    const r = respostaDaElevenLabs(401, '{"detail":{"status":"detected_unusual_activity","message":"Unusual activity detected. Free Tier usage disabled."}}');
    expect(r).toEqual({ status: "valid", aviso: expect.stringContaining("plano gratuito") });
  });

  it.each<[number | null, string]>([
    [200, "valid"], [401, "invalid"], [403, "invalid"], [429, "error"], [500, "error"], [503, "error"], [null, "error"],
  ])("ElevenLabs respondeu %j: %s", (http, status) => {
    const r = respostaDaElevenLabs(http);
    expect(r.status).toBe(status);
    // Fora do ar ou no limite não é veredito sobre a chave: a pessoa lê o que fazer.
    expect(r.aviso).toBe(status === "error" ? "Não deu para conferir a chave com a ElevenLabs agora. Tente de novo em alguns instantes." : undefined);
  });
});

describe("respostaDaConferencia", () => {
  const conf = (situacao: ConferenciaDaChave["situacao"], texto = ""): ConferenciaDaChave => ({
    situacao, guardar: situacao !== "recusada" && situacao !== "indisponivel", texto,
  });

  it("ok: valid, sem aviso", () => {
    expect(respostaDaConferencia(conf("ok"))).toEqual({ status: "valid" });
  });

  it.each(["sem_saldo", "sem_acesso", "no_limite"] as const)(
    "%s: valid com o texto como aviso",
    (situacao) => {
      expect(respostaDaConferencia(conf(situacao, "texto de teste"))).toEqual({ status: "valid", aviso: "texto de teste" });
    },
  );

  it("nao_conferida: valid com o texto do teste (o da hora de guardar mandaria testar aqui mesmo)", () => {
    expect(respostaDaConferencia(conf("nao_conferida", "Teste em Configurações › Integrações"))).toEqual({ status: "valid", aviso: MSG_TESTE_NAO_CONFERIDA });
    expect(MSG_TESTE_NAO_CONFERIDA).not.toContain("Configurações");
  });

  it("recusada: invalid, sem aviso", () => {
    expect(respostaDaConferencia(conf("recusada", "x"))).toEqual({ status: "invalid" });
  });

  it("indisponivel: error com a mensagem do teste (sem 'não foi guardada')", () => {
    const r = respostaDaConferencia(conf("indisponivel", "x"));
    expect(r).toEqual({ status: "error", aviso: MSG_TESTE_INDISPONIVEL });
    expect(MSG_TESTE_INDISPONIVEL).not.toContain("não foi guardada");
  });
});
