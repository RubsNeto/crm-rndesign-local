// Function equipe (achado S11): as regras do núcleo com portas falsas. Nada
// sai da máquina.
import { describe, it, expect, vi } from "vitest";
import {
  BAN_BLOQUEIO, BAN_LIBERA, MAX_CANAIS, MSG_AUTH_BLOQUEAR, MSG_AUTH_LIBERAR, MSG_BANCO, MSG_CANAIS, MSG_CONVITE,
  MSG_EMAIL, MSG_GERENTE, MSG_HERDEIRO, MSG_OUTRA_ORG, MSG_PAPEL, MSG_RODIZIO, MSG_SI_DESATIVAR, MSG_SI_GERENTE, MSG_SI_REJEITAR,
  MSG_UNICO_ADMIN, PAPEIS, RecusaDaEquipe,
  type Alvo, type PortasEquipe, executarEquipe, papelNoBanco,
} from "../../supabase/functions/equipe/nucleo";
import type { UsuarioAtivo } from "../../supabase/functions/_shared/usuario";

const ORG = "11111111-1111-4111-8111-111111111111";
const OUTRA_ORG = "22222222-2222-4222-8222-222222222222";
const ATOR: UsuarioAtivo = { userId: "aaaaaaaa-0000-4000-8000-000000000001", orgId: ORG, ehAdmin: true };
const ALVO = "bbbbbbbb-0000-4000-8000-000000000002";
const DE_FORA = "cccccccc-0000-4000-8000-000000000003";
const GERENTE = "dddddddd-0000-4000-8000-000000000004";
const RECUSADO = "eeeeeeee-0000-4000-8000-000000000005";
const CONVITE = "ffffffff-0000-4000-8000-000000000006";

const pessoa = (extra: Partial<Alvo> = {}): Alvo => ({ orgId: ORG, ativo: true, aprovado: true, funcao: "agente", ...extra });
const PESSOAS: Record<string, Alvo> = {
  [ATOR.userId]: pessoa({ funcao: null }),
  [ALVO]: pessoa(),
  [DE_FORA]: pessoa({ orgId: OUTRA_ORG }),
  [GERENTE]: pessoa({ funcao: "gerente" }),
  [RECUSADO]: pessoa({ ativo: false, aprovado: false }),
};

interface Opcoes {
  admins?: number;
  bancoFalha?: boolean;
  authFalha?: boolean;
  authSumiu?: boolean;
}

function falsas(o: Opcoes = {}) {
  const ordem: string[] = [];
  const banco = <T,>(valor: T) => async (): Promise<T> => {
    ordem.push("banco");
    return valor;
  };
  const portas = {
    alvo: vi.fn<PortasEquipe["alvo"]>(async (id) => {
      if (o.bancoFalha) throw new Error("banco");
      return PESSOAS[id] ?? null;
    }),
    adminsAtivos: vi.fn<PortasEquipe["adminsAtivos"]>(async () => o.admins ?? 2),
    atualizarPerfil: vi.fn<PortasEquipe["atualizarPerfil"]>(banco(true)),
    aprovar: vi.fn<PortasEquipe["aprovar"]>(banco(undefined)),
    definirPapel: vi.fn<PortasEquipe["definirPapel"]>(banco(undefined)),
    tirarDaEquipe: vi.fn<PortasEquipe["tirarDaEquipe"]>(async (_org, _id, repassar) => {
      ordem.push("banco");
      return repassar ? { contatos: 3 } : null;
    }),
    repassar: vi.fn<PortasEquipe["repassar"]>(banco({ contatos: 2 })),
    convidar: vi.fn<PortasEquipe["convidar"]>(banco(CONVITE)),
    criarContaConvidada: vi.fn<PortasEquipe["criarContaConvidada"]>(banco(undefined)),
    cancelarConvite: vi.fn<PortasEquipe["cancelarConvite"]>(banco(true)),
    banir: vi.fn<PortasEquipe["banir"]>(async () => {
      ordem.push("auth");
      if (o.authFalha) throw new Error("auth");
      return o.authSumiu ? "sumiu" : "ok";
    }),
  };
  /** Nada gravado e o login intacto. */
  const nadaFeito = () => expect(ordem).toEqual([]);
  return { portas, ordem, nadaFeito };
}

const pedir = (acao: string, extra: Record<string, unknown> = {}, user_id = ALVO) => ({ acao, user_id, ...extra });
const ok = { status: 200, corpo: { ok: true } };

describe("equipe: cada ação", () => {
  it("aprovar não mexe no login de quem só esperava", async () => {
    const { portas, ordem } = falsas();
    expect(await executarEquipe(ATOR, pedir("aprovar"), portas)).toEqual(ok);
    expect(portas.aprovar).toHaveBeenCalledWith(ORG, ALVO);
    expect(ordem).toEqual(["banco"]);
  });

  it("aprovar quem foi recusado antes também libera o login", async () => {
    const { portas, ordem } = falsas();
    expect(await executarEquipe(ATOR, pedir("aprovar", {}, RECUSADO), portas)).toEqual(ok);
    expect(portas.banir).toHaveBeenCalledWith(RECUSADO, BAN_LIBERA);
    expect(ordem).toEqual(["banco", "auth"]);
  });

  it("rejeitar desliga e desaprova, depois bloqueia o login", async () => {
    const { portas, ordem } = falsas();
    expect(await executarEquipe(ATOR, pedir("rejeitar"), portas)).toEqual(ok);
    expect(portas.atualizarPerfil).toHaveBeenCalledWith(ALVO, ORG, { is_active: false, is_approved: false });
    expect(portas.banir).toHaveBeenCalledWith(ALVO, BAN_BLOQUEIO);
    expect(ordem).toEqual(["banco", "auth"]);
  });

  it("desativar sem dizer o herdeiro deixa os clientes no nome da pessoa", async () => {
    const { portas, ordem } = falsas();
    const r = await executarEquipe(ATOR, pedir("desativar"), portas);
    expect(r).toEqual({ status: 200, corpo: { ok: true, carteira: null } });
    expect(portas.tirarDaEquipe).toHaveBeenCalledWith(ORG, ALVO, false, null);
    expect(portas.banir).toHaveBeenCalledWith(ALVO, BAN_BLOQUEIO);
    expect(ordem).toEqual(["banco", "auth"]);
  });

  it("desativar passa a carteira para o herdeiro ou deixa sem responsável, e conta o que passou", async () => {
    const { portas } = falsas();
    const r = await executarEquipe(ATOR, pedir("desativar", { herdeiro: GERENTE }), portas);
    expect(r.corpo).toEqual({ ok: true, carteira: { contatos: 3 } });
    expect(portas.tirarDaEquipe).toHaveBeenLastCalledWith(ORG, ALVO, true, GERENTE);
    await executarEquipe(ATOR, pedir("desativar", { herdeiro: null }), portas);
    expect(portas.tirarDaEquipe).toHaveBeenLastCalledWith(ORG, ALVO, true, null);
  });

  it("repassar entrega a carteira sem mexer no acesso", async () => {
    const { portas, ordem } = falsas();
    expect(await executarEquipe(ATOR, pedir("repassar", { herdeiro: GERENTE }), portas)).toEqual({
      status: 200, corpo: { ok: true, carteira: { contatos: 2 } },
    });
    expect(portas.repassar).toHaveBeenCalledWith(ORG, ALVO, GERENTE);
    expect(ordem).toEqual(["banco"]);
  });

  it.each([["desativar"], ["repassar"]])("%s: o herdeiro não pode ser a própria pessoa nem um texto qualquer", async (acao) => {
    const { portas, nadaFeito } = falsas();
    for (const herdeiro of [ALVO, "x", 1]) {
      expect(await executarEquipe(ATOR, pedir(acao, { herdeiro }), portas)).toEqual({ status: 400, corpo: { error: MSG_HERDEIRO } });
    }
    nadaFeito();
  });

  it("repassar sem dizer para quem → 400", async () => {
    const { portas, nadaFeito } = falsas();
    expect((await executarEquipe(ATOR, pedir("repassar"), portas)).status).toBe(400);
    nadaFeito();
  });

  it("reativar liga e libera o login", async () => {
    const { portas, ordem } = falsas();
    expect(await executarEquipe(ATOR, pedir("reativar"), portas)).toEqual(ok);
    expect(portas.atualizarPerfil).toHaveBeenCalledWith(ALVO, ORG, { is_active: true });
    expect(portas.banir).toHaveBeenCalledWith(ALVO, BAN_LIBERA);
    expect(ordem).toEqual(["banco", "auth"]);
  });

  it("os quatro papéis da tela viram papel de acesso e função no CRM", async () => {
    expect(PAPEIS.map((p) => [p, papelNoBanco(p)])).toEqual([
      ["admin", { papel: "admin", crmRole: null }],
      ["diretor", { papel: "member", crmRole: "diretor" }],
      ["gerente", { papel: "member", crmRole: "gerente" }],
      ["vendedor", { papel: "member", crmRole: "agente" }],
    ]);
    const { portas } = falsas();
    expect(await executarEquipe(ATOR, pedir("trocar_papel", { papel: "gerente" }), portas)).toEqual(ok);
    expect(portas.definirPapel).toHaveBeenCalledWith(ORG, ALVO, { papel: "member", crmRole: "gerente" });
  });

  it("trocar_papel sem papel válido → 400", async () => {
    const { portas, nadaFeito } = falsas();
    for (const papel of ["dono", "member", undefined]) {
      expect(await executarEquipe(ATOR, pedir("trocar_papel", { papel }), portas)).toEqual({ status: 400, corpo: { error: MSG_PAPEL } });
    }
    nadaFeito();
  });

  it("gerente: só um gerente ativo da empresa; null tira", async () => {
    const { portas } = falsas();
    expect(await executarEquipe(ATOR, pedir("gerente", { gerente_id: GERENTE }), portas)).toEqual(ok);
    expect(portas.atualizarPerfil).toHaveBeenLastCalledWith(ALVO, ORG, { manager_id: GERENTE });
    expect(await executarEquipe(ATOR, pedir("gerente", { gerente_id: null }), portas)).toEqual(ok);
    expect(portas.atualizarPerfil).toHaveBeenLastCalledWith(ALVO, ORG, { manager_id: null });
    portas.atualizarPerfil.mockClear();
    for (const [gerente_id, msg] of [[ATOR.userId, MSG_GERENTE], [DE_FORA, MSG_GERENTE], [ALVO, MSG_SI_GERENTE], ["x", MSG_GERENTE]]) {
      expect(await executarEquipe(ATOR, pedir("gerente", { gerente_id }), portas)).toEqual({ status: 400, corpo: { error: msg } });
    }
    expect(portas.atualizarPerfil).not.toHaveBeenCalled();
  });

  it("rodízio põe e tira o administrador da fila de quem recebe leads", async () => {
    const { portas } = falsas();
    await executarEquipe(ATOR, pedir("rodizio", { participa: true }, ATOR.userId), portas);
    expect(portas.atualizarPerfil).toHaveBeenLastCalledWith(ATOR.userId, ORG, { crm_role: "agente" });
    await executarEquipe(ATOR, pedir("rodizio", { participa: false }, ATOR.userId), portas);
    expect(portas.atualizarPerfil).toHaveBeenLastCalledWith(ATOR.userId, ORG, { crm_role: null });
    expect((await executarEquipe(ATOR, pedir("rodizio"), portas)).status).toBe(400);
  });

  it("rodízio não troca, sem querer, o papel de um gerente", async () => {
    const { portas, nadaFeito } = falsas();
    expect(await executarEquipe(ATOR, pedir("rodizio", { participa: true }, GERENTE), portas))
      .toEqual({ status: 400, corpo: { error: MSG_RODIZIO } });
    nadaFeito();
  });

  it("canais grava a lista (sem repetidos); vazia vale", async () => {
    const { portas } = falsas();
    expect((await executarEquipe(ATOR, pedir("canais", { canais: ["a", "b", "a"] }), portas)).status).toBe(200);
    expect(portas.atualizarPerfil).toHaveBeenCalledWith(ALVO, ORG, { assigned_channels: ["a", "b"] });
    expect((await executarEquipe(ATOR, pedir("canais", { canais: [] }), portas)).status).toBe(200);
    expect(portas.atualizarPerfil).toHaveBeenLastCalledWith(ALVO, ORG, { assigned_channels: [] });
  });

  it("canais: mais de 20, texto acima de 40, não-texto ou sem lista → 400", async () => {
    const { portas, nadaFeito } = falsas();
    const muitos = Array.from({ length: MAX_CANAIS + 1 }, (_, i) => `c${i}`);
    for (const canais of [muitos, ["x".repeat(41)], [1], ["ok", null], "a", undefined]) {
      const r = await executarEquipe(ATOR, pedir("canais", { canais }), portas);
      expect(r).toEqual({ status: 400, corpo: { error: MSG_CANAIS } });
    }
    nadaFeito();
  });

  it("ação desconhecida, user_id que não é uuid ou corpo vazio → 400 sem tocar no banco", async () => {
    const { portas } = falsas();
    for (const corpo of [pedir("apagar"), pedir("aprovar", {}, "nao-e-uuid"), null, [], "x"]) {
      expect((await executarEquipe(ATOR, corpo, portas)).status).toBe(400);
    }
    expect(portas.alvo).not.toHaveBeenCalled();
  });
});

describe("equipe: convite", () => {
  const convidar = (extra: Record<string, unknown> = {}) => ({ acao: "convidar", email: " Ana@Empresa.com ", papel: "vendedor", ...extra });

  it("o master cria a conta diretamente com o convite e senha inicial", async () => {
    const { portas } = falsas();
    expect(await executarEquipe(ATOR, convidar({ nome: "Ana Souza", senha_inicial: "123456" }), portas)).toEqual(ok);
    expect(portas.criarContaConvidada).toHaveBeenCalledWith(CONVITE, "ana@empresa.com", "Ana Souza", "123456");
    expect((await executarEquipe(ATOR, convidar({ nome: "Ana Souza", senha_inicial: "fraca" }), portas)).status).toBe(400);
  });

  it("cria com o e-mail limpo, o papel e o gerente, e devolve o id do link", async () => {
    const { portas } = falsas();
    expect(await executarEquipe(ATOR, convidar({ gerente_id: GERENTE }), portas)).toEqual({ status: 200, corpo: { ok: true, convite: CONVITE } });
    expect(portas.convidar).toHaveBeenCalledWith(ORG, ATOR.userId, "ana@empresa.com", { papel: "member", crmRole: "agente" }, GERENTE);
  });

  it("só vendedor leva gerente", async () => {
    const { portas } = falsas();
    await executarEquipe(ATOR, convidar({ papel: "diretor", gerente_id: GERENTE }), portas);
    expect(portas.convidar).toHaveBeenCalledWith(ORG, ATOR.userId, "ana@empresa.com", { papel: "member", crmRole: "diretor" }, null);
    expect((await executarEquipe(ATOR, convidar({ papel: "admin" }), portas)).status).toBe(403);
  });

  it("e-mail torto, papel fora da lista ou gerente que não é id → 400", async () => {
    const { portas, nadaFeito } = falsas();
    for (const email of ["", "ana", "ana@empresa", "a b@c.com", "a@b.com, c@d.com", 1]) {
      expect(await executarEquipe(ATOR, convidar({ email }), portas)).toEqual({ status: 400, corpo: { error: MSG_EMAIL } });
    }
    expect((await executarEquipe(ATOR, convidar({ papel: "dono" }), portas)).corpo).toEqual({ error: MSG_PAPEL });
    expect((await executarEquipe(ATOR, convidar({ gerente_id: "x" }), portas)).corpo).toEqual({ error: MSG_GERENTE });
    nadaFeito();
  });

  it("a recusa do banco chega à tela como veio", async () => {
    const { portas } = falsas();
    portas.convidar.mockRejectedValueOnce(new RecusaDaEquipe("Essa pessoa já está na equipe."));
    expect(await executarEquipe(ATOR, convidar(), portas)).toEqual({ status: 400, corpo: { error: "Essa pessoa já está na equipe." } });
  });

  it("cancelar: só o que está aberto", async () => {
    const { portas } = falsas();
    expect(await executarEquipe(ATOR, { acao: "cancelar_convite", convite_id: CONVITE }, portas)).toEqual(ok);
    expect(portas.cancelarConvite).toHaveBeenCalledWith(ORG, CONVITE);
    portas.cancelarConvite.mockResolvedValueOnce(false);
    expect(await executarEquipe(ATOR, { acao: "cancelar_convite", convite_id: CONVITE }, portas)).toEqual({ status: 404, corpo: { error: MSG_CONVITE } });
    expect((await executarEquipe(ATOR, { acao: "cancelar_convite", convite_id: "x" }, portas)).status).toBe(400);
  });
});

describe("equipe: mesma empresa", () => {
  it.each(["aprovar", "rejeitar", "desativar", "reativar", "canais", "trocar_papel", "gerente", "rodizio", "repassar"])(
    "%s em alguém de outra empresa → 404, nada gravado",
    async (acao) => {
      const { portas, nadaFeito } = falsas();
      const extra = { papel: "vendedor", canais: [], gerente_id: null, participa: true, herdeiro: null };
      const r = await executarEquipe(ATOR, pedir(acao, extra, DE_FORA), portas);
      expect(r).toEqual({ status: 404, corpo: { error: MSG_OUTRA_ORG } });
      nadaFeito();
    },
  );

  it("alvo sem perfil → 404", async () => {
    const { portas } = falsas();
    const r = await executarEquipe(ATOR, pedir("aprovar", {}, "99999999-0000-4000-8000-000000000009"), portas);
    expect(r.status).toBe(404);
  });

  it("perfil que não mudou (UPDATE com 0 linhas) → 404, sem mexer no login", async () => {
    const { portas } = falsas();
    portas.atualizarPerfil.mockResolvedValueOnce(false);
    const r = await executarEquipe(ATOR, pedir("rejeitar"), portas);
    expect(r.status).toBe(404);
    expect(portas.banir).not.toHaveBeenCalled();
  });
});

describe("equipe: a si mesmo", () => {
  it("não desativa a si mesmo (403)", async () => {
    const { portas, nadaFeito } = falsas();
    const r = await executarEquipe(ATOR, pedir("desativar", {}, ATOR.userId), portas);
    expect(r).toEqual({ status: 403, corpo: { error: MSG_SI_DESATIVAR } });
    nadaFeito();
  });

  it("não rejeita a si mesmo (403), nem com o id em maiúsculas", async () => {
    const { portas, nadaFeito } = falsas();
    const r = await executarEquipe(ATOR, pedir("rejeitar", {}, ATOR.userId.toUpperCase()), portas);
    expect(r).toEqual({ status: 403, corpo: { error: MSG_SI_REJEITAR } });
    nadaFeito();
  });

  it("único admin não se rebaixa (403)", async () => {
    const { portas, nadaFeito } = falsas({ admins: 1 });
    const r = await executarEquipe(ATOR, pedir("trocar_papel", { papel: "vendedor" }, ATOR.userId), portas);
    expect(r).toEqual({ status: 403, corpo: { error: MSG_UNICO_ADMIN } });
    nadaFeito();
  });

  it("com outro admin ativo, pode se rebaixar", async () => {
    const { portas } = falsas({ admins: 2 });
    const r = await executarEquipe(ATOR, pedir("trocar_papel", { papel: "diretor" }, ATOR.userId), portas);
    expect(r.status).toBe(200);
    expect(portas.definirPapel).toHaveBeenCalledWith(ORG, ATOR.userId, { papel: "member", crmRole: "diretor" });
  });

  it("rebaixar outra pessoa não conta os admins", async () => {
    const { portas } = falsas({ admins: 1 });
    const r = await executarEquipe(ATOR, pedir("trocar_papel", { papel: "vendedor" }), portas);
    expect(r.status).toBe(200);
    expect(portas.adminsAtivos).not.toHaveBeenCalled();
  });
});

describe("equipe: falhas", () => {
  it.each([
    ["desativar", MSG_AUTH_BLOQUEAR],
    ["rejeitar", MSG_AUTH_BLOQUEAR],
    ["reativar", MSG_AUTH_LIBERAR],
  ])("%s com o Auth falhando → 500, com o banco já gravado", async (acao, msg) => {
    const { portas, ordem } = falsas({ authFalha: true });
    const r = await executarEquipe(ATOR, pedir(acao), portas);
    expect(r).toEqual({ status: 500, corpo: { error: msg } });
    expect(ordem).toEqual(["banco", "auth"]);
  });

  it("usuário que sumiu do Auth conta como feito", async () => {
    const { portas } = falsas({ authSumiu: true });
    for (const acao of ["desativar", "rejeitar", "reativar"]) {
      expect(await executarEquipe(ATOR, pedir(acao), portas)).toMatchObject({ status: 200, corpo: { ok: true } });
    }
  });

  it("herdeiro que o banco recusou: a mensagem chega à tela e o login fica como estava", async () => {
    const { portas } = falsas();
    portas.tirarDaEquipe.mockRejectedValueOnce(new RecusaDaEquipe("Escolha uma pessoa ativa da equipe."));
    const r = await executarEquipe(ATOR, pedir("desativar", { herdeiro: RECUSADO }), portas);
    expect(r).toEqual({ status: 400, corpo: { error: "Escolha uma pessoa ativa da equipe." } });
    expect(portas.banir).not.toHaveBeenCalled();
  });

  it("erro do banco → 500 sem tocar no Auth", async () => {
    const { portas, nadaFeito } = falsas({ bancoFalha: true });
    const r = await executarEquipe(ATOR, pedir("desativar"), portas);
    expect(r).toEqual({ status: 500, corpo: { error: MSG_BANCO } });
    nadaFeito();
  });

  it("quem não é admin é recusado (403), mesmo se o index.ts falhar em conferir", async () => {
    const { portas } = falsas();
    const r = await executarEquipe({ ...ATOR, ehAdmin: false }, pedir("aprovar"), portas);
    expect(r.status).toBe(403);
    expect(portas.alvo).not.toHaveBeenCalled();
  });
});
