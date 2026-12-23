// As ferramentas do assistente (supabase/functions/_shared/assistente/
// ferramentas.ts): a de proposta e a do fato só para administrador, e as leituras da tela de IA.
import { describe, expect, it } from "vitest";
import { bancoFalso } from "@/test/bancoFalso";

// ferramentas.ts importa tipos do esm.sh e o ai.ts (Deno), que o tsc do app não
// resolve: o vitest carrega o módulo por um caminho em variável, que o tsc não segue.
type Ferramenta = { name: string; description: string; parameters: Record<string, unknown> };
interface ModuloFerramentas {
  FERRAMENTA_ABRIR_TELA: Ferramenta;
  FERRAMENTA_OTIMIZAR_PROMPT: Ferramenta;
  FERRAMENTA_SUGERIR_FATO: Ferramenta;
  FERRAMENTAS_DA_TELA_DE_IA: Ferramenta[];
  FERRAMENTAS_ASSISTENTE: Ferramenta[];
  ferramentasDoAssistente(ehAdmin: boolean): Ferramenta[];
  SO_PARA_ADMINISTRADOR: ReadonlySet<string>;
  executarFerramentaAssistente(ctx: unknown, nome: string, args: Record<string, unknown>): Promise<string>;
  rotaValida(caminho: string): boolean;
  limparLinks(texto: string, ehAdmin: boolean): string;
  semTelasDeAdministrador(valor: unknown): unknown;
}
const caminho = "../../../supabase/functions/_shared/assistente/ferramentas";
const {
  FERRAMENTA_ABRIR_TELA, FERRAMENTA_OTIMIZAR_PROMPT, FERRAMENTA_SUGERIR_FATO, FERRAMENTAS_ASSISTENTE, FERRAMENTAS_DA_TELA_DE_IA, SO_PARA_ADMINISTRADOR,
  executarFerramentaAssistente, ferramentasDoAssistente, rotaValida, limparLinks, semTelasDeAdministrador,
} =
  (await import(/* @vite-ignore */ caminho)) as ModuloFerramentas;

const nomes = (lista: { name: string }[]) => lista.map((f) => f.name);

describe("ferramentasDoAssistente", () => {
  it("membro não recebe otimizar_prompt_ia", () => {
    expect(nomes(ferramentasDoAssistente(false))).not.toContain("otimizar_prompt_ia");
  });

  it("administrador recebe otimizar_prompt_ia, com o pedido e o mensagem_id; o escopo não é argumento", () => {
    expect(nomes(ferramentasDoAssistente(true))).toContain("otimizar_prompt_ia");
    expect(FERRAMENTA_OTIMIZAR_PROMPT.name).toBe("otimizar_prompt_ia");
    const propriedades = Object.keys((FERRAMENTA_OTIMIZAR_PROMPT.parameters as { properties: object }).properties);
    expect(propriedades).toEqual(["pedido", "mensagem_id"]);
    // Quem decide se o prompt é revisto inteiro é o servidor (lerPedido).
    expect(propriedades).not.toContain("inteiro");
    expect((FERRAMENTA_OTIMIZAR_PROMPT.parameters as { required: string[] }).required).toEqual(["pedido"]);
  });

  it("sugerir_fato e respostas_da_ia são só do administrador", () => {
    expect(FERRAMENTA_SUGERIR_FATO.name).toBe("sugerir_fato");
    expect((FERRAMENTA_SUGERIR_FATO.parameters as { required: string[] }).required).toEqual(["titulo", "texto"]);
    expect(nomes(FERRAMENTAS_DA_TELA_DE_IA)).toContain("respostas_da_ia");
    expect(nomes(ferramentasDoAssistente(true))).toEqual(expect.arrayContaining(["sugerir_fato", "respostas_da_ia"]));
    expect(nomes(ferramentasDoAssistente(false))).not.toContain("sugerir_fato");
    expect(nomes(ferramentasDoAssistente(false))).not.toContain("respostas_da_ia");
    expect(nomes(FERRAMENTAS_ASSISTENTE)).not.toContain("respostas_da_ia");
  });

  it("a lista padrão não tem a de proposta e não cresce a cada chamada", () => {
    const antes = FERRAMENTAS_ASSISTENTE.length;
    ferramentasDoAssistente(true);
    ferramentasDoAssistente(true);
    expect(FERRAMENTAS_ASSISTENTE.length).toBe(antes);
    expect(nomes(FERRAMENTAS_ASSISTENTE)).not.toContain("otimizar_prompt_ia");
  });

  it("as leituras da tela de IA (config_ia e pendencias_conhecimento) são só do administrador", () => {
    expect(nomes(ferramentasDoAssistente(true))).toEqual(expect.arrayContaining(["config_ia", "perfil_empresa", "pendencias_conhecimento", "estado_da_conta"]));
    expect(nomes(ferramentasDoAssistente(false))).not.toContain("config_ia");
    expect(nomes(ferramentasDoAssistente(false))).not.toContain("pendencias_conhecimento");
    expect(nomes(FERRAMENTAS_ASSISTENTE)).not.toContain("config_ia");
    expect([...SO_PARA_ADMINISTRADOR].sort()).toEqual(["config_ia", "otimizar_prompt_ia", "pendencias_conhecimento", "respostas_da_ia", "sugerir_fato"]);
  });

  it("perfil_empresa e estado_da_conta valem para todos (o que a empresa vende serve a qualquer pessoa da equipe)", () => {
    expect(nomes(ferramentasDoAssistente(false))).toEqual(expect.arrayContaining(["perfil_empresa", "estado_da_conta"]));
  });

  it("o executor comum nunca cria proposta: otimizar_prompt_ia é só da function", async () => {
    const ctx = { db: {}, orgId: "org1", userId: "u1", ehAdmin: true };
    expect(JSON.parse(await executarFerramentaAssistente(ctx, "otimizar_prompt_ia", { pedido: "x" }))).toEqual({ erro: "Ferramenta desconhecida." });
  });

  it("o executor comum nunca prepara fato: sugerir_fato é só da function", async () => {
    const ctx = { db: {}, orgId: "org1", userId: "u1", ehAdmin: true };
    expect(JSON.parse(await executarFerramentaAssistente(ctx, "sugerir_fato", { titulo: "x", texto: "y" }))).toEqual({ erro: "Ferramenta desconhecida." });
  });

  it("respostas_da_ia passa pelo executor comum (leitura com o JWT da pessoa)", async () => {
    // conversa_id inválido nem chega ao banco: o db vazio não é tocado.
    const ctx = { db: {}, orgId: "org1", userId: "u1", ehAdmin: true };
    expect(JSON.parse(await executarFerramentaAssistente(ctx, "respostas_da_ia", { conversa_id: "x" }))).toMatchObject({ motivo: "sem_conversa", total: 0 });
  });
});

// Abrir a tela pedida (_interno/docs/spec-assistente-abrir-tela.md, T1).
describe("negócios parados", () => {
  const ha = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString();
  // A previsão de fechamento grava no negócio quando alguém abre o cartão: todos foram abertos hoje.
  const negocio = (id: string, contact_id: string | null = null) => ({
    id, title: id, value: 100, status: "open", stage_id: "e1", owner_id: "u1", contact_id, created_at: ha(60), updated_at: ha(0), contacts: null,
  });
  const TABELAS: Record<string, object[]> = {
    pipeline_stages: [{ id: "e1", name: "Proposta", order: 1, pipeline_id: "p1", pipelines: { name: "Vendas" } }],
    deals: [negocio("so-aberto"), negocio("com-atividade"), negocio("com-conversa"), negocio("conversa-do-contato", "c1")],
    activities: [{ deal_id: "com-atividade", created_at: ha(2) }, { deal_id: "so-aberto", created_at: ha(40) }],
    conversations: [
      { deal_id: "com-conversa", contact_id: null, last_message_at: ha(1) }, { deal_id: null, contact_id: "c1", last_message_at: ha(3) },
    ],
  };
  const buscar = async (args: Record<string, unknown>) => {
    const { admin } = bancoFalso((p) => TABELAS[p.tabela]);
    return JSON.parse(await executarFerramentaAssistente({ db: admin, orgId: "org1", userId: "u1", ehAdmin: true }, "buscar_negocios", args)) as {
      total: number; negocios: { titulo: string; dias_sem_movimento: number }[];
    };
  };

  it("parado é quem não teve atividade nem mensagem: abrir o cartão não conta", async () => {
    const { negocios } = await buscar({ parados_dias: 14 });
    expect(negocios.map((n) => [n.titulo, n.dias_sem_movimento])).toEqual([["so-aberto", 40]]);
  });

  it("sem o filtro, cada um diz há quantos dias está sem movimento", async () => {
    const { negocios } = await buscar({});
    expect(negocios.map((n) => n.dias_sem_movimento)).toEqual([40, 2, 1, 3]);
  });
});

// As consultas rodam com o login da pessoa: o que a carteira esconde não pode virar "zero".
describe("quem vê só os próprios clientes", () => {
  const TABELAS: Record<string, object[]> = {
    pipelines: [{ id: "p1", name: "Vendas", is_default: true }],
    pipeline_stages: [{ id: "e1", name: "Proposta", order: 1, pipeline_id: "p1", win_probability: 50 }],
    profiles: [["eu", "Ana"], ["beto", "Beto"]].map(([id, full_name]) => ({ id, full_name, email: `${id}@x.com`, is_active: true, is_approved: true })),
  };
  const perguntar = async (ferramenta: string, veTudo: boolean | null, equipe: string[] = ["eu"]) => {
    const { admin } = bancoFalso(
      (p) => (p.tabela === "deals" ? (p.filtros.some((f) => f[1] === "status" && f[2] === "open") ? [{ owner_id: "eu", stage_id: "e1", value: 100 }] : []) : TABELAS[p.tabela]),
      { ve_a_empresa_toda: () => veTudo, equipe_que_vejo: () => equipe, has_role: () => false },
    );
    return JSON.parse(await executarFerramentaAssistente({ db: admin, orgId: "org1", userId: "eu", ehAdmin: false }, ferramenta, {})) as {
      aviso?: string; pessoas?: { nome: string; negocios_abertos?: number }[]; funis?: unknown[];
    };
  };

  it("equipe: o colega fora do alcance vem sem número, e o aviso diz que não é zero", async () => {
    const r = await perguntar("equipe", false);
    expect(r.pessoas?.map((p) => [p.nome, p.negocios_abertos])).toEqual([["Ana", 1], ["Beto", undefined]]);
    expect(r.aviso).toMatch(/Não diga que é zero/);
  });

  it("equipe: o gerente vê os números de quem é do time dele", async () => {
    expect((await perguntar("equipe", false, ["eu", "beto"])).pessoas?.map((p) => p.negocios_abertos)).toEqual([1, 0]);
  });

  it.each([true, null])("quem vê a empresa toda (%s) recebe todos os números, sem aviso", async (veTudo) => {
    const r = await perguntar("equipe", veTudo);
    expect(r.aviso).toBeUndefined();
    expect(r.pessoas?.map((p) => p.negocios_abertos)).toEqual([1, 0]);
    expect((await perguntar("resumo_funil", veTudo)).aviso).toBeUndefined();
  });

  it("resumo_funil: o total vai com o aviso de que não é o da empresa", async () => {
    const r = await perguntar("resumo_funil", false);
    expect(r.funis).toHaveLength(1);
    expect(r.aviso).toMatch(/não os da empresa toda/);
  });
});

describe("abrir_tela", () => {
  const tela = (FERRAMENTA_ABRIR_TELA.parameters as { properties: { tela: { enum: string[]; description: string } } }).properties.tela;

  it("está nas listas dos dois papéis, uma vez só", () => {
    for (const ehAdmin of [true, false]) {
      expect(nomes(ferramentasDoAssistente(ehAdmin)).filter((n) => n === "abrir_tela")).toHaveLength(1);
    }
    expect(FERRAMENTA_ABRIR_TELA.name).toBe("abrir_tela");
  });

  it("não é só de administrador: quem recusa a tela de administrador é o abrirTela", () => {
    expect(SO_PARA_ADMINISTRADOR.has("abrir_tela")).toBe(false);
  });

  it("recebe só a tela, um id do catálogo, e a descrição do argumento traz o nome de cada uma", async () => {
    const { TELAS_DO_APP } = await import("../../../supabase/functions/_shared/assistente/telas");
    expect((FERRAMENTA_ABRIR_TELA.parameters as { required: string[] }).required).toEqual(["tela"]);
    expect(Object.keys((FERRAMENTA_ABRIR_TELA.parameters as { properties: object }).properties)).toEqual(["tela"]);
    expect(tela.enum).toEqual(TELAS_DO_APP.map((t) => t.id));
    for (const t of TELAS_DO_APP) expect(tela.description).toContain(`${t.id} (${t.rotulo})`);
  });

  it("a descrição diz quando abrir, quando só explicar e o que responder em cada retorno", () => {
    const d = FERRAMENTA_ABRIR_TELA.description;
    expect(d).toMatch(/ir, abrir ou achar uma tela/);
    expect(d).toContain("onde fica");
    expect(d).toMatch(/Não use em 'como eu faço\.\.\.': aí não abra nada, explique os passos e ponha o link da tela/);
    expect(d).toContain("com abriu, uma linha só, 'Abri <nome da tela>.', sem link e sem caminho");
    expect(d).toContain("com jaEsta, 'Você já está em <nome da tela>.'");
    expect(d).toContain("com erro, explique o erro");
    expect(d).not.toMatch(/[—–]/);
  });

  it("a descrição diz para não usá-la junto com proposta, Fato ou diagnóstico (a tela não abriria)", () => {
    expect(FERRAMENTA_ABRIR_TELA.description).toContain(
      "Não use junto com uma proposta, um Fato ou o diagnóstico de uma resposta errada: nesses casos a tela não abre.",
    );
  });

  it("o executor comum não a conhece: ela só roda na function", async () => {
    const ctx = { db: {}, orgId: "org1", userId: "u1", ehAdmin: true };
    expect(JSON.parse(await executarFerramentaAssistente(ctx, "abrir_tela", { tela: "negocios" }))).toEqual({ erro: "Ferramenta desconhecida." });
  });
});

describe("os links da resposta e a pontuação", () => {
  it("a resposta nova não manda para /lead-scoring: o link vira texto", () => {
    expect(rotaValida("/lead-scoring")).toBe(false);
    expect(limparLinks("Veja [a pontuação](/lead-scoring).", true)).toBe("Veja a pontuação.");
    expect(limparLinks("Veja [a pontuação](/lead-scoring).", false)).toBe("Veja a pontuação.");
  });

  it("os links de Contatos por pontuação e das regras continuam", () => {
    expect(rotaValida("/contacts?ordem=pontuacao")).toBe(true);
    expect(rotaValida("/settings/pontuacao")).toBe(true);
    const texto = "Em [Contatos](/contacts?ordem=pontuacao) e nas [regras](/settings/pontuacao).";
    expect(limparLinks(texto, true)).toBe(texto);
  });
});

// A pessoa da equipe não recebe caminho que acaba em "Acesso restrito" (TRV-8 da varredura).
describe("o que o membro recebe das telas de administrador", () => {
  it("a resposta: o link da tela de administrador vira texto; o do que é dele fica", () => {
    expect(limparLinks("Em [Contatos](/contacts), [Canais](/settings/canais?conta=2) e [Seu perfil](/settings/perfil).", false))
      .toBe("Em [Contatos](/contacts), Canais e [Seu perfil](/settings/perfil).");
  });

  it("o resultado da ferramenta: o caminho e o link somem em qualquer nível, e o resto fica igual", () => {
    expect(semTelasDeAdministrador({
      total: 2, ok: true, vazio: null,
      tela: "/settings/ia?aba=knowledge",
      itens: [{ link: "/settings/agenda" }, { link: "/settings/team", texto: "Peça em [Usuários](/settings/team)." }, "/deals"],
    })).toEqual({
      total: 2, ok: true, vazio: null,
      tela: "tela só de administrador",
      itens: [{ link: "/settings/agenda" }, { link: "tela só de administrador", texto: "Peça em Usuários." }, "/deals"],
    });
  });

  it("ajuda_plataforma: o guia chega ao administrador com o caminho, e ao membro sem ele", async () => {
    const pedir = (ehAdmin: boolean) =>
      executarFerramentaAssistente({ db: {}, orgId: "org1", userId: "u1", ehAdmin }, "ajuda_plataforma", { tema: "convidar usuário" });
    expect(await pedir(true)).toContain("/settings/team");
    const doMembro = await pedir(false);
    expect(doMembro).not.toMatch(/\/settings\/(?!perfil|notifications|agenda)/);
    expect(doMembro).toContain("tela só de administrador");
  });
});
