// Cadastro e convite: validate-signup (quem pode criar conta e o que o link de
// convite mostra) e bootstrap-profile (a conta pronta para entrar). As regras
// dos núcleos com portas falsas; nada sai da máquina.
import { describe, expect, it, vi } from "vitest";
import { idDoConvite, lerConvite, type ConviteLido } from "../../supabase/functions/_shared/convite";
import { conferirCadastro, type PortasDoCadastro } from "../../supabase/functions/validate-signup/nucleo";
import { EMAIL_MASTER, MSG_CADASTRO_RESTRITO } from "../../supabase/functions/_shared/acesso-master";
import { prepararConta, type Conta, type Papel, type PerfilDaConta, type PortasDaConta } from "../../supabase/functions/bootstrap-profile/nucleo";

const CONVITE = "aaaaaaaa-0000-4000-8000-000000000001";
const aberto: ConviteLido = { situacao: "aberto", email: "ana@fora.com", empresa: "Clínica Sol", convidou: "Bia" };

describe("convite: leitura", () => {
  it("só aceita id no formato de id", () => {
    expect(idDoConvite(` ${CONVITE.toUpperCase()} `)).toBe(CONVITE);
    for (const v of ["", "abc", null, undefined, 1, `${CONVITE}' or 1=1`]) expect(idDoConvite(v)).toBeNull();
  });
  it("convite que não existe ou veio torto é null", () => {
    expect(lerConvite(null)).toBeNull();
    expect(lerConvite({ situacao: "outra", email: "a@b.c" })).toBeNull();
    expect(lerConvite({ situacao: "aberto", email: "a@b.c", empresa: " ", convidou: "Bia" })).toEqual({
      situacao: "aberto", email: "a@b.c", empresa: null, convidou: "Bia",
    });
  });
});

function cadastro(o: { contas?: boolean; convite?: ConviteLido | null } = {}) {
  const portas = {
    temConta: vi.fn<PortasDoCadastro["temConta"]>(async () => o.contas ?? true),
    convite: vi.fn<PortasDoCadastro["convite"]>(async () => o.convite ?? null),
  };
  return portas;
}

describe("validate-signup: o link de convite", () => {
  it("aberto: devolve o e-mail, a empresa e quem convidou", async () => {
    const r = await conferirCadastro({ convite: CONVITE }, cadastro({ convite: aberto }));
    expect(r).toEqual({ status: 200, corpo: { convite: aberto } });
  });
  it.each(["aceito", "cancelado", "vencido"] as const)("%s: diz só a situação, sem o e-mail", async (situacao) => {
    const r = await conferirCadastro({ convite: CONVITE }, cadastro({ convite: { ...aberto, situacao } }));
    expect(r.corpo).toEqual({ convite: { situacao } });
  });
  it("inexistente ou torto: null, sem ir ao banco com o torto", async () => {
    expect((await conferirCadastro({ convite: CONVITE }, cadastro())).corpo).toEqual({ convite: null });
    const portas = cadastro();
    expect((await conferirCadastro({ convite: "x" }, portas)).corpo).toEqual({ convite: null });
    expect(portas.convite).not.toHaveBeenCalled();
  });
});

describe("validate-signup: quem pode se cadastrar", () => {
  it("somente o e-mail master pode criar a primeira conta", async () => {
    const portas = cadastro({ contas: false });
    expect((await conferirCadastro({ email: EMAIL_MASTER.toUpperCase() }, portas)).corpo).toEqual({ allowed: true, aprovacao: false });
    expect((await conferirCadastro({ email: "a@fora.com" }, portas)).corpo).toEqual({ allowed: false, message: MSG_CADASTRO_RESTRITO });
  });
  it("depois do primeiro acesso, somente um convite válido libera o cadastro", async () => {
    const portas = cadastro({ convite: aberto });
    expect((await conferirCadastro({ email: "Ana@fora.com", convite: CONVITE }, portas)).corpo).toEqual({ allowed: true, aprovacao: false });
    expect((await conferirCadastro({ email: "ana@fora.com" }, portas)).corpo).toMatchObject({ allowed: false });
    expect((await conferirCadastro({ email: "ze@fora.com", convite: CONVITE }, portas)).corpo).toMatchObject({ allowed: false });
    const vencido = cadastro({ convite: { ...aberto, situacao: "vencido" } });
    expect((await conferirCadastro({ email: "ana@fora.com", convite: CONVITE }, vencido)).corpo).toMatchObject({ allowed: false });
  });
  it("sem e-mail → 400", async () => {
    for (const corpo of [null, {}, { email: 1 }, { email: "semarroba" }]) {
      expect((await conferirCadastro(corpo, cadastro())).status).toBe(400);
    }
  });
});

interface Estado {
  perfil: PerfilDaConta | null;
  papel: Papel | null;
  /** O banco ainda não tem administrador, e esta conta é a primeira. */
  vaga: boolean;
  exige: boolean | null;
  convite: { papel: Papel } | null;
}

function conta(estado: Partial<Estado> = {}) {
  const e: Estado = { perfil: null, papel: null, vaga: false, exige: null, convite: null, ...estado };
  const portas = {
    perfil: vi.fn<PortasDaConta["perfil"]>(async () => e.perfil),
    papel: vi.fn<PortasDaConta["papel"]>(async () => e.papel),
    criarDono: vi.fn<PortasDaConta["criarDono"]>(async () => e.vaga),
    exigeAprovacao: vi.fn<PortasDaConta["exigeAprovacao"]>(async () => e.exige),
    criarPerfil: vi.fn<PortasDaConta["criarPerfil"]>(async (_c, aprovado) => {
      e.perfil = { is_approved: aprovado, is_active: true, temFuncao: false };
    }),
    gravarPapel: vi.fn<PortasDaConta["gravarPapel"]>(async (_id, papel) => { e.papel = papel; }),
    aceitarConvite: vi.fn<PortasDaConta["aceitarConvite"]>(async () => {
      if (!e.convite) return false;
      e.papel = e.convite.papel;
      return true;
    }),
  };
  return portas;
}

const ANA: Conta = { id: "u1", email: "ana@fora.com", nome: "Ana", emailConfirmado: true, convite: null };
const MASTER: Conta = { ...ANA, email: EMAIL_MASTER };
const COM_CONVITE: Conta = { ...ANA, convite: CONVITE };

describe("bootstrap-profile: a conta pronta", () => {
  it("a primeira conta da cópia é a do administrador, aprovada: o banco grava tudo de uma vez", async () => {
    const portas = conta({ vaga: true });
    expect(await prepararConta(MASTER, portas)).toEqual({ created: true, isApproved: true, role: "admin" });
    expect(portas.criarDono).toHaveBeenCalledWith(MASTER);
    expect(portas.criarPerfil).not.toHaveBeenCalled();
    expect(portas.gravarPapel).not.toHaveBeenCalled();
  });
  it("quem já administra não disputa a vaga", async () => {
    const portas = conta({ perfil: { is_approved: true, is_active: true, temFuncao: true }, papel: "admin", vaga: true });
    expect(await prepararConta(ANA, portas)).toEqual({ created: false, isApproved: true, role: "admin" });
    expect(portas.criarDono).not.toHaveBeenCalled();
  });
  it("sem a chave de aprovação, a segunda conta espera (antes entrava aprovada)", async () => {
    const vaga = conta({ vaga: true });
    expect(await prepararConta(ANA, vaga)).toEqual({ created: true, isApproved: false, role: "member" });
    expect(vaga.criarDono).not.toHaveBeenCalled();
    expect(await prepararConta(ANA, conta({ exige: false }))).toMatchObject({ isApproved: true });
  });
  it("perfil sem papel: com a vaga aberta vira administradora; sem ela, membro à espera", async () => {
    const pendente = { is_approved: false, is_active: true, temFuncao: false };
    expect(await prepararConta(MASTER, conta({ perfil: { ...pendente }, vaga: true }))).toEqual({ created: false, isApproved: true, role: "admin" });
    const portas = conta({ perfil: { ...pendente } });
    expect(await prepararConta(ANA, portas)).toEqual({ created: false, isApproved: false, role: "member" });
    expect(portas.gravarPapel).toHaveBeenCalledWith("u1", "member");
  });
  it("convite certo aprova e traz o papel, com ou sem o gatilho do cadastro", async () => {
    const semGatilho = conta({ convite: { papel: "admin" } });
    expect(await prepararConta(COM_CONVITE, semGatilho)).toEqual({ created: true, isApproved: true, role: "admin" });
    const comGatilho = conta({ perfil: { is_approved: false, is_active: true, temFuncao: false }, papel: "member", convite: { papel: "member" } });
    expect(await prepararConta(COM_CONVITE, comGatilho)).toEqual({ created: false, isApproved: true, role: "member" });
    expect(comGatilho.aceitarConvite).toHaveBeenCalledWith(CONVITE, COM_CONVITE);
  });
  it("com a aprovação desligada, a conta já nasce aprovada e o convite ainda traz o papel", async () => {
    const semGatilho = conta({ exige: false, convite: { papel: "admin" } });
    expect(await prepararConta(COM_CONVITE, semGatilho)).toEqual({ created: true, isApproved: true, role: "admin" });
    const comGatilho = conta({ perfil: { is_approved: true, is_active: true, temFuncao: false }, papel: "member", convite: { papel: "admin" } });
    expect(await prepararConta(COM_CONVITE, comGatilho)).toEqual({ created: false, isApproved: true, role: "admin" });
    // Convite que não vale mais: a pessoa continua dentro, como estava.
    expect(await prepararConta(COM_CONVITE, conta({ exige: false }))).toEqual({ created: true, isApproved: true, role: "member" });
  });
  it("duas chamadas juntas: a segunda acha o convite já usado e responde o que ficou gravado", async () => {
    const portas = conta({ perfil: { is_approved: false, is_active: true, temFuncao: false }, papel: "member" });
    // A outra chamada aprovou a conta entre a leitura do perfil e o convite.
    portas.aceitarConvite.mockImplementation(async () => {
      portas.perfil.mockResolvedValue({ is_approved: true, is_active: true, temFuncao: false });
      portas.papel.mockResolvedValue("admin");
      return false;
    });
    expect(await prepararConta(COM_CONVITE, portas)).toEqual({ created: false, isApproved: true, role: "admin" });
  });
  it("duas abas na conta nova: a outra já aplicou o convite de administrador, e esta não põe outro papel por cima", async () => {
    const portas = conta();
    portas.criarPerfil.mockImplementation(async () => {
      portas.perfil.mockResolvedValue({ is_approved: true, is_active: true, temFuncao: false });
      portas.papel.mockResolvedValue("admin");
    });
    expect(await prepararConta(COM_CONVITE, portas)).toEqual({ created: true, isApproved: true, role: "admin" });
    expect(portas.gravarPapel).not.toHaveBeenCalled();
    expect(portas.aceitarConvite).not.toHaveBeenCalled();
  });
  it("convite que o banco recusa deixa a conta pendente", async () => {
    expect(await prepararConta(COM_CONVITE, conta())).toMatchObject({ isApproved: false });
  });
  it("não usa o convite antes de o e-mail ser confirmado, nem em conta desativada ou que já tem papel", async () => {
    const semConfirmar = conta({ convite: { papel: "admin" } });
    await prepararConta({ ...COM_CONVITE, emailConfirmado: false }, semConfirmar);
    expect(semConfirmar.aceitarConvite).not.toHaveBeenCalled();
    const desativada = conta({ perfil: { is_approved: false, is_active: false, temFuncao: false }, papel: "member", convite: { papel: "admin" } });
    expect(await prepararConta(COM_CONVITE, desativada)).toMatchObject({ isApproved: false, role: "member" });
    expect(desativada.aceitarConvite).not.toHaveBeenCalled();
    for (const [temFuncao, papel] of [[true, "member"], [false, "admin"]] as const) {
      const dentro = conta({ perfil: { is_approved: true, is_active: true, temFuncao }, papel, convite: { papel: "member" } });
      expect(await prepararConta(COM_CONVITE, dentro)).toEqual({ created: false, isApproved: true, role: papel });
      expect(dentro.aceitarConvite).not.toHaveBeenCalled();
    }
  });
});
