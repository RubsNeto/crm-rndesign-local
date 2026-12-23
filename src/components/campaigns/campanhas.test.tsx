import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Campaign, ResultadoDaCampanha } from "@/hooks/useCampaigns";
import type { Salvo } from "@/hooks/useResultadoNaLista";
import type { ContaDaCampanha } from "@/lib/campaign-channels";
import { CANAL } from "@/lib/marca";
import { bloco, lerCss } from "@/test/css";

/**
 * As peças de Campanhas: a janela da campanha (por qual número sai, o público, o modelo com as
 * variáveis dele, o horário e o que vai para o banco), a gaveta com o resultado, a janela do
 * modelo (campos do kit e a validação no campo), os modelos de cada número na Tabela e os
 * rascunhos com o "Enviar para aprovação" à vista e o apagar no menu, com confirmação.
 */

const banco = vi.hoisted(() => ({
  setup: { temProvedorOficial: true } as Record<string, unknown>,
  modelos: undefined as undefined | { provider: string; templates: unknown[] },
  modelosCarregando: false,
  modelosErro: null as unknown,
  /** De qual número os modelos foram pedidos, a cada desenho da tela. */
  modelosDe: [] as unknown[][],
  /** O público pedido ao banco, a cada desenho da tela. */
  publicoDe: [] as unknown[][],
  resultado: undefined as undefined | ResultadoDaCampanha,
  erroDoResultado: null as unknown,
  lerResultado: vi.fn(),
  rascunhos: [] as unknown[],
  criarCampanha: vi.fn(),
  criarModelo: vi.fn(),
  enviarRascunho: vi.fn(),
  enviandoRascunho: null as null | { id: string },
  apagarRascunho: vi.fn(),
  alcance: 7 as number | undefined,
}));
const avisos = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("sonner", () => ({ toast: avisos }));
vi.mock("@/components/ui/select", () => import("@/test/selectDeTeste"));
vi.mock("@/hooks/useTags", () => ({ useTags: () => ({ data: [{ id: "t1", name: "Clientes" }] }) }));
vi.mock("@/hooks/useWhatsAppConfig", () => ({ useWhatsAppSetup: () => ({ data: banco.setup }) }));
vi.mock("@/hooks/useCampaigns", () => ({
  CAMPAIGN_STATUS_LABEL: { paused: "Pausada", sending: "Enviando", completed: "Concluída", draft: "Rascunho" },
  useAudiencePreview: (...p: unknown[]) => {
    banco.publicoDe.push(p);
    return { data: p[2] ? banco.alcance : undefined, isLoading: false };
  },
  useCreateCampaign: () => ({ mutateAsync: banco.criarCampanha, isPending: false }),
  useResultadoDaCampanha: () => ({ data: banco.resultado, error: banco.erroDoResultado, refetch: banco.lerResultado }),
}));
vi.mock("@/hooks/useMessageTemplates", () => ({
  TEMPLATE_STATUS_LABEL: { APPROVED: "Aprovado", PENDING: "Em revisão", REJECTED: "Rejeitado" },
  TEMPLATE_CATEGORY_LABEL: { MARKETING: "Marketing", UTILITY: "Utilidade", AUTHENTICATION: "Autenticação" },
  useMessageTemplates: (...p: unknown[]) => {
    banco.modelosDe.push(p);
    return {
      data: banco.modelos,
      isLoading: banco.modelosCarregando,
      error: banco.modelosErro,
      refetch: vi.fn(),
      isFetching: false,
    };
  },
  useCreateMessageTemplate: () => ({ mutateAsync: banco.criarModelo, isPending: false }),
}));
vi.mock("@/hooks/useWhatsappTemplateDrafts", () => ({
  useWhatsappTemplateDrafts: () => ({ data: banco.rascunhos }),
  useSubmitTemplateDraft: () => ({
    mutateAsync: banco.enviarRascunho,
    isPending: !!banco.enviandoRascunho,
    variables: banco.enviandoRascunho ?? undefined,
  }),
  useDeleteTemplateDraft: () => ({ mutateAsync: banco.apagarRascunho, isPending: false }),
}));

import { CampaignDrawer } from "./CampaignDrawer";
import { CampaignFormDialog } from "./CampaignFormDialog";
import { TemplateDraftsList } from "./TemplateDraftsList";
import { TemplateFormDialog } from "./TemplateFormDialog";
import { TemplatesTab } from "./TemplatesTab";

const conta = (extra: Partial<ContaDaCampanha> = {}): ContaDaCampanha => ({
  id: "meta-1", provider: "meta_official", channel: "whatsapp", role: "ativo", is_active: true,
  label: "Vendas", detalhe: "5511987654321", ...extra,
});
const META = conta();
const ZERNIO = conta({ id: "zernio-1", provider: "zernio", label: "Loja", detalhe: "66f1a2b3c4d5" });

const modelo = (name: string, body_text: string, extra: Record<string, unknown> = {}) => ({
  id: name, name, status: "APPROVED", category: "MARKETING", language: "pt_BR", body_text, param_count: 0, ...extra,
});
const OFERTA = modelo("oferta", "Olá {{1}}, seu cupom é {{2}}.", { param_count: 2 });

const RASCUNHO = {
  id: "r1", name: "boas_vindas", category: "UTILITY", language: "pt_BR", status: "draft",
  body_text: "Olá {{1}}!", error: null, example_params: ["Ana"],
};

async function escolherNoMenu(rotuloDoMenu: string, item: string) {
  fireEvent.keyDown(screen.getByRole("button", { name: rotuloDoMenu }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
}

async function itensDoMenu(rotuloDoMenu: string) {
  fireEvent.keyDown(screen.getByRole("button", { name: rotuloDoMenu }), { key: "Enter" });
  return (await screen.findAllByRole("menuitem")).map((i) => i.textContent);
}

const comRotas = (no: JSX.Element) => <MemoryRouter>{no}</MemoryRouter>;

// A Tabela vira lista abaixo de 900 px: o celular é a consulta que casa.
const matchMediaOriginal = window.matchMedia;
function noCelular() {
  window.matchMedia = ((query: string) => ({
    matches: query === "(max-width: 899px)",
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

beforeEach(() => {
  banco.setup = { temProvedorOficial: true };
  banco.modelos = { provider: "meta_official", templates: [] };
  banco.modelosCarregando = false;
  banco.modelosErro = null;
  banco.modelosDe = [];
  banco.publicoDe = [];
  banco.resultado = undefined;
  banco.erroDoResultado = null;
  banco.lerResultado = vi.fn();
  banco.rascunhos = [];
  banco.alcance = 7;
  banco.criarCampanha = vi.fn().mockResolvedValue({ id: "nova", total: 7 });
  banco.criarModelo = vi.fn().mockResolvedValue({ name: "confirmacao", status: "PENDING" });
  banco.enviarRascunho = vi.fn().mockResolvedValue(undefined);
  banco.enviandoRascunho = null;
  banco.apagarRascunho = vi.fn().mockResolvedValue(undefined);
  avisos.success.mockReset();
  avisos.error.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  window.matchMedia = matchMediaOriginal;
});

const janela = (contas: ContaDaCampanha[], mais: Partial<Parameters<typeof CampaignFormDialog>[0]> = {}) =>
  render(comRotas(<CampaignFormDialog open onOpenChange={vi.fn()} contas={contas} {...mais} />));
const avancar = () => fireEvent.click(screen.getByTestId("campanha-avancar"));
const escolher = (rotulo: string, valor: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
const opcoesDe = (rotulo: string) => [...(screen.getByLabelText(rotulo) as HTMLSelectElement).options].map((o) => o.text);

/** Até a mensagem: canal e público como vieram. */
function irAteAMensagem() {
  avancar();
  avancar();
}
/** Da mensagem até a revisão, sem horário. */
function irAteARevisao() {
  avancar();
  avancar();
}
const criar = async () => {
  await act(async () => {
    fireEvent.click(screen.getByTestId("campanha-criar"));
  });
};

describe("CampaignFormDialog: por onde ela sai", () => {
  it("o canal é um CampoDeEscolha do kit e cada número, um rádio com a legenda; o passo sem travessão", () => {
    janela([META]);
    expect(screen.getByText("Passo 1 de 5: Canal")).toBeInTheDocument();
    const canal = screen.getByLabelText("Canal");
    expect(canal.tagName).toBe("SELECT");
    expect(canal.className).toMatch(/gatilho/);
    const grupo = screen.getByRole("group", { name: "Enviar por" });
    const numero = within(grupo).getByRole("radio", { name: "Vendas" });
    expect(numero).toBeChecked();
    expect(numero).toHaveAccessibleDescription("API Oficial (Meta) · (11) 98765-4321");
    // O Zernio não tem conta: desligado, com o porquê ligado ao rádio.
    const zernio = within(grupo).getByRole("radio", { name: "Zernio" });
    expect(zernio).toBeDisabled();
    expect(zernio).toHaveAccessibleDescription("Nenhuma conta deste canal está ligada no Zernio.");
    expect(document.body.textContent).not.toMatch(/[–—]/);
  });

  it.runIf(CANAL === "subido")("no Subido, cada provedor leva o logo dele ao lado do nome", () => {
    janela([META]);
    const logos = [...screen.getByRole("group", { name: "Enviar por" }).querySelectorAll("[data-logo]")];
    expect(logos.map((l) => l.getAttribute("data-logo"))).toEqual(["meta_official", "zernio"]);
  });

  // Com dois números o CRM escolhia um sozinho, e o cliente recebia de um número que não conhece.
  it("com dois números, sai pelo que a pessoa escolher, com os modelos dele", async () => {
    banco.modelos = { provider: "zernio", templates: [modelo("aviso", "Loja aberta.")] };
    janela([META, ZERNIO]);
    fireEvent.click(screen.getByRole("radio", { name: "Loja" }));
    irAteAMensagem();
    expect(banco.modelosDe.at(-1)).toEqual([true, "zernio-1"]);
    escolher("Nome da campanha", "Aviso");
    escolher("Modelo aprovado", "aviso|pt_BR");
    irAteARevisao();
    expect(screen.getByTestId("campanha-revisao")).toHaveTextContent("Loja · Zernio");
    await criar();
    expect(banco.criarCampanha).toHaveBeenCalledWith(expect.objectContaining({ provedor: "zernio", contaId: "zernio-1" }));
  });

  it("o número que só responde não dá para escolher, e a janela já abre no que serve", () => {
    janela([conta({ id: "p", label: "Suporte", role: "passivo" }), conta({ id: "b", label: "Vendas", role: "ambos" })]);
    const suporte = screen.getByRole("radio", { name: "Suporte" });
    expect(suporte).toBeDisabled();
    expect(suporte).toHaveAccessibleDescription(/só responde.*Configurações › Canais/);
    expect(screen.getByRole("radio", { name: "Vendas" })).toBeChecked();
  });

  it("todos os números só respondem: diz onde mudar, em vez de mandar conectar outro", () => {
    janela([conta({ role: "passivo" })]);
    expect(screen.getByRole("heading", { name: "Seus números só respondem" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Configurar canais" })).toHaveAttribute("href", "/settings/canais");
  });

  it("sem conta oficial: diz qual conectar", () => {
    janela([conta({ provider: "evolution" })]);
    expect(screen.getByRole("heading", { name: "Nenhum canal disponível" })).toBeInTheDocument();
  });
});

describe("CampaignFormDialog: o público", () => {
  it("conta quem recebe antes de escrever; por tag, só depois de escolher a tag", () => {
    janela([META]);
    avancar();
    expect(screen.getByTestId("campanha-alcance")).toHaveTextContent("7 contatos recebem esta campanha.");
    expect(banco.publicoDe.at(-1)).toEqual(["whatsapp", null, true]);
    escolher("Público", "tag");
    expect(banco.publicoDe.at(-1)).toEqual(["whatsapp", null, false]);
    expect(screen.getByTestId("campanha-motivo")).toHaveTextContent("Escolha a tag do público.");
    expect(screen.getByTestId("campanha-avancar")).toBeDisabled();
    escolher("Tag", "t1");
    expect(banco.publicoDe.at(-1)).toEqual(["whatsapp", "t1", true]);
    expect(screen.queryByTestId("campanha-motivo")).not.toBeInTheDocument();
  });

  it("ninguém para receber: não avança", () => {
    banco.alcance = 0;
    janela([META]);
    avancar();
    expect(screen.getByTestId("campanha-motivo")).toHaveTextContent("Nenhum contato deste público pode receber mensagem neste canal.");
    expect(screen.getByTestId("campanha-avancar")).toBeDisabled();
  });
});

describe("CampaignFormDialog: a mensagem", () => {
  it("não avança sem o nome, nem sem escolher o modelo", () => {
    banco.modelos = { provider: "meta_official", templates: [OFERTA] };
    janela([META]);
    irAteAMensagem();
    expect(screen.getByTestId("campanha-motivo")).toHaveTextContent("Informe o nome da campanha.");
    expect(screen.getByTestId("campanha-avancar")).toBeDisabled();
    escolher("Nome da campanha", "Promo");
    expect(screen.getByTestId("campanha-motivo")).toHaveTextContent("Escolha um modelo aprovado.");
    expect(document.body.textContent).not.toMatch(/template/i);
  });

  it("só entram os aprovados; sem modelo é escolha de quem usa a Meta, e diz a quem chega", () => {
    banco.modelos = { provider: "meta_official", templates: [OFERTA, modelo("novo", "Oi", { status: "PENDING" })] };
    janela([META]);
    irAteAMensagem();
    expect(opcoesDe("Modelo aprovado")).toEqual(["oferta (pt_BR)", "Sem modelo: só para quem escreveu nas últimas 24 horas"]);
  });

  it("no Zernio o modelo é obrigatório: não existe a opção sem modelo", () => {
    banco.modelos = { provider: "zernio", templates: [OFERTA] };
    janela([ZERNIO]);
    irAteAMensagem();
    expect(opcoesDe("Modelo aprovado")).toEqual(["oferta (pt_BR)"]);
    expect(screen.queryByLabelText("Mensagem")).not.toBeInTheDocument();
  });

  it("número sem modelo aprovado: leva a criar um", () => {
    janela([ZERNIO]);
    irAteAMensagem();
    expect(screen.getByRole("link", { name: "Criar um modelo" })).toHaveAttribute("href", "/settings/campaigns?tab=templates");
  });

  it("falha ao ler os modelos: o motivo fica no campo", () => {
    banco.modelos = undefined;
    banco.modelosErro = new Error("O acesso da Meta venceu.");
    janela([META]);
    irAteAMensagem();
    expect(screen.getByText("O acesso da Meta venceu.")).toBeInTheDocument();
  });

  // Antes a pessoa digitava {{nome}} na ordem certa, e errar fazia a Meta recusar sem dizer por quê.
  it("cada variável do modelo diz de onde vem, com a prévia, e vai na ordem do modelo", async () => {
    banco.modelos = { provider: "meta_official", templates: [OFERTA] };
    janela([META]);
    irAteAMensagem();
    escolher("Nome da campanha", "  Promo  ");
    escolher("Modelo aprovado", "oferta|pt_BR");
    // Depois do "Olá" vem o nome; o resto a pessoa preenche.
    expect(screen.getByLabelText("Variável {{1}}")).toHaveValue("nome");
    expect(screen.getByLabelText("Variável {{2}}")).toHaveValue("fixo");
    expect(screen.getByTestId("campanha-motivo")).toHaveTextContent("Escreva o texto da variável {{2}}.");
    fireEvent.change(screen.getByLabelText("Texto para todos"), { target: { value: "DEZ" } });
    fireEvent.change(screen.getByLabelText("Se faltar no contato"), { target: { value: "cliente" } });
    expect(screen.getByTestId("camp-var-previa")).toHaveTextContent("Olá [Nome], seu cupom é DEZ.");
    irAteARevisao();
    expect(screen.getByTestId("campanha-revisao")).toHaveTextContent("oferta (pt_BR)");
    expect(screen.getByTestId("campanha-revisao-mensagem")).toHaveTextContent("Olá [Nome], seu cupom é DEZ.");
    expect(document.body.textContent).toContain("Quem cobra cada mensagem entregue é a Meta");
    await criar();
    expect(banco.criarCampanha).toHaveBeenCalledWith({
      nome: "Promo",
      mensagem: "Olá {{1}}, seu cupom é {{2}}.",
      canal: "whatsapp",
      provedor: "meta_official",
      contaId: "meta-1",
      tagId: null,
      quando: null,
      modelo: { nome: "oferta", idioma: "pt_BR" },
      variaveis: [{ fonte: "nome", valor: "cliente" }, { fonte: "fixo", valor: "DEZ" }],
    });
  });

  it("a fonte 'Atendente' não aparece: na campanha ninguém atende", () => {
    banco.modelos = { provider: "meta_official", templates: [OFERTA] };
    janela([META]);
    irAteAMensagem();
    escolher("Modelo aprovado", "oferta|pt_BR");
    expect(opcoesDe("Variável {{1}}")).toContain("Empresa");
    expect(opcoesDe("Variável {{1}}")).not.toContain("Atendente");
  });

  it("outro canal não tem modelo: a mensagem é livre, com as variáveis de um clique", () => {
    janela([conta({ id: "x1", provider: "zernio", channel: "twitter", label: "@loja" })]);
    irAteAMensagem();
    expect(screen.queryByLabelText("Modelo aprovado")).not.toBeInTheDocument();
    expect(banco.modelosDe.at(-1)).toEqual([false, "x1"]);
    fireEvent.click(screen.getByTestId("var-nome"));
    expect(screen.getByLabelText("Mensagem")).toHaveValue("{{nome}}");
  });
});

describe("CampaignFormDialog: horário, revisão e criar", () => {
  function semModeloAteOHorario() {
    irAteAMensagem();
    escolher("Nome da campanha", "Promo");
    escolher("Modelo aprovado", "__none__");
    escolher("Mensagem", " Olá {{nome}} ");
    avancar();
  }

  it("criar sem modelo: grava o texto e, com aoSalvar, não avisa (a lista destaca a linha)", async () => {
    const aoSalvar = vi.fn<(s: Salvo) => void>();
    const fechar = vi.fn();
    janela([META], { onOpenChange: fechar, aoSalvar });
    semModeloAteOHorario();
    avancar();
    expect(within(screen.getByTestId("campanha-revisao")).getByText("Sem modelo")).toBeInTheDocument();
    expect(within(screen.getByTestId("campanha-revisao")).getByText("Quando você disparar")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("Quem cobra");
    await criar();
    expect(banco.criarCampanha).toHaveBeenCalledWith(expect.objectContaining({ mensagem: "Olá {{nome}}", modelo: null, variaveis: [], quando: null }));
    expect(aoSalvar).toHaveBeenCalledWith(expect.objectContaining({ id: "nova", criado: true }));
    expect(avisos.success).not.toHaveBeenCalled();
    expect(fechar).toHaveBeenCalledWith(false);
  });

  it("criar sem aoSalvar: avisa com o número de destinatários", async () => {
    janela([META]);
    semModeloAteOHorario();
    avancar();
    await criar();
    expect(avisos.success).toHaveBeenCalledWith("Campanha criada com 7 destinatários.");
  });

  it("horário que já passou não vale; com um que vai chegar, ela é agendada", async () => {
    janela([META]);
    semModeloAteOHorario();
    escolher("Agendamento (opcional)", "2020-01-01T10:00");
    expect(screen.getByTestId("campanha-motivo")).toHaveTextContent("Escolha um horário que ainda não passou.");
    expect(screen.getByTestId("campanha-avancar")).toBeDisabled();
    // Um ano que não cabe no calendário das campanhas é engano de digitação.
    escolher("Agendamento (opcional)", "2099-01-01T10:00");
    expect(screen.getByTestId("campanha-motivo")).toHaveTextContent("Confira a data e a hora.");
    const anoQueVem = new Date().getFullYear() + 1;
    escolher("Agendamento (opcional)", `${anoQueVem}-01-15T10:00`);
    avancar();
    expect(screen.getByTestId("campanha-criar")).toHaveTextContent("Agendar campanha");
    await criar();
    expect(banco.criarCampanha).toHaveBeenCalledWith(expect.objectContaining({ quando: `${anoQueVem}-01-15T13:00:00.000Z` }));
  });

  it("o banco recusa: o motivo aparece e a janela fica aberta, com tudo preenchido", async () => {
    banco.criarCampanha = vi.fn().mockRejectedValue(new Error("Nenhum contato deste público pode receber mensagem neste canal."));
    const fechar = vi.fn();
    janela([META], { onOpenChange: fechar });
    semModeloAteOHorario();
    avancar();
    await criar();
    expect(avisos.error).toHaveBeenCalledWith("Nenhum contato deste público pode receber mensagem neste canal.");
    expect(fechar).not.toHaveBeenCalled();
    expect(screen.getByTestId("campanha-revisao")).toHaveTextContent("Promo");
  });
});

describe("CampaignDrawer: a campanha aberta", () => {
  const campanha = (extra: Partial<Campaign> = {}) => ({
    id: "c1", name: "Black Friday", channel: "whatsapp", provider: "meta_official", status: "completed",
    message_template: "Olá {{1}}!", template_name: "oferta", template_language: "pt_BR", variables: [{ fonte: "nome", valor: "" }],
    source_tag_id: null, total_recipients: 50, motivo_da_pausa: null, created_at: "2026-12-20T12:00:00Z",
    scheduled_at: null, started_at: "2026-12-20T13:00:00Z", completed_at: "2026-12-20T13:10:00Z", ...extra,
  }) as Campaign;
  const RESULTADO: ResultadoDaCampanha = {
    total: 50, enviadas: 40, entregues: 30, lidas: 20, responderam: 4, falharam: 2, na_fila: 8,
    motivos: [{ motivo: "Este número não tem WhatsApp.", quantos: 2 }],
  };
  const gaveta = (c: Campaign | null, aoFechar = vi.fn()) =>
    render(comRotas(<CampaignDrawer campanha={c} por={() => "Vendas"} acao={() => <button>Continuar</button>} aoFechar={aoFechar} />));

  it("mostra quem recebeu, leu e respondeu, sobre o que saiu, e por que o resto não saiu", () => {
    banco.resultado = RESULTADO;
    gaveta(campanha());
    expect(screen.getByRole("heading", { name: "Black Friday" })).toBeInTheDocument();
    expect(screen.getByText(/· Vendas$/)).toBeInTheDocument();
    const numeros = screen.getByTestId("campanha-numeros");
    for (const texto of ["Enviadas40", "Entregues (75%)30", "Lidas (50%)20", "Responderam (10%)4", "Não saíram2", "Na fila8"]) {
      expect(numeros).toHaveTextContent(texto);
    }
    expect(screen.getByTestId("campanha-motivos")).toHaveTextContent("Este número não tem WhatsApp. (2 contatos)");
    expect(screen.getByText("Olá [Nome]!")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("pausada: diz o motivo, quanto já andou e deixa continuar", () => {
    banco.resultado = RESULTADO;
    gaveta(campanha({ status: "paused", motivo_da_pausa: "O acesso da Meta venceu.", completed_at: null }));
    expect(screen.getByTestId("campanha-gaveta")).toHaveTextContent("O acesso da Meta venceu. Quem falta recebe quando você continuar.");
    expect(screen.getByRole("progressbar", { name: "Andamento do envio" })).toHaveAttribute("aria-valuenow", "84");
    expect(screen.getByRole("button", { name: "Continuar" })).toBeInTheDocument();
  });

  it("parada sem ter saído, como a que ficou agendada na versão anterior: não diz que parou de enviar", () => {
    gaveta(campanha({ status: "paused", started_at: null, completed_at: null, motivo_da_pausa: "Confira o público." }));
    expect(screen.getByText("Ela ainda não saiu")).toBeInTheDocument();
    expect(screen.queryByText("Ela parou de enviar")).not.toBeInTheDocument();
  });

  it("pausada por alguém: não inventa um defeito", () => {
    banco.resultado = RESULTADO;
    gaveta(campanha({ status: "paused" }));
    expect(screen.getByTestId("campanha-gaveta")).toHaveTextContent("Você pausou o envio.");
    expect(screen.queryByText("Ela parou de enviar")).not.toBeInTheDocument();
  });

  it("ainda não saiu: sem números, só o que foi combinado", () => {
    gaveta(campanha({ status: "draft", started_at: null, completed_at: null, source_tag_id: "t1", template_name: null, message_template: "Oi, {{nome}}" }));
    expect(screen.queryByTestId("campanha-numeros")).not.toBeInTheDocument();
    expect(screen.getByText("Tag: Clientes")).toBeInTheDocument();
    expect(screen.getByText("Oi, {{nome}}")).toBeInTheDocument();
  });

  it("o resultado não veio: o motivo e o tentar de novo, com o resto da gaveta no lugar", () => {
    banco.erroDoResultado = new Error("Sem conexão.");
    gaveta(campanha());
    expect(screen.getByText("Sem conexão.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(banco.lerResultado).toHaveBeenCalled();
    expect(screen.getByText("Todos que o canal alcança")).toBeInTheDocument();
  });

  it("fecha no X", () => {
    banco.resultado = RESULTADO;
    const aoFechar = vi.fn();
    gaveta(campanha(), aoFechar);
    fireEvent.keyDown(screen.getByTestId("campanha-gaveta"), { key: "Escape" });
    expect(aoFechar).toHaveBeenCalled();
  });
});

describe("TemplateFormDialog (modelo de WhatsApp)", () => {
  it("campos do kit; criar vazio mostra o erro no campo e não envia", async () => {
    render(<TemplateFormDialog open onOpenChange={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Novo modelo" })).toBeInTheDocument();
    expect(screen.getByLabelText("Categoria").className).toMatch(/gatilho/);
    fireEvent.click(screen.getByRole("button", { name: "Criar modelo" }));
    expect(await screen.findByText("Informe o nome do modelo.")).toBeInTheDocument();
    expect(screen.getByText("Escreva o texto do modelo.")).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveAttribute("aria-invalid", "true");
    expect(banco.criarModelo).not.toHaveBeenCalled();
    expect(avisos.error).not.toHaveBeenCalled();
  });

  it("pede o exemplo de cada variável no campo dela e grava o mesmo de antes", async () => {
    render(<TemplateFormDialog open onOpenChange={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Confirmacao" } });
    fireEvent.change(screen.getByLabelText("Texto"), { target: { value: "Olá {{1}}" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar modelo" }));
    expect(await screen.findByText("Informe um exemplo para {{1}}.")).toBeInTheDocument();
    expect(banco.criarModelo).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Exemplo para {{1}}"), { target: { value: " Maria " } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Criar modelo" }));
    });
    expect(banco.criarModelo).toHaveBeenCalledWith({
      name: "confirmacao",
      category: "UTILITY",
      language: "pt_BR",
      body_text: "Olá {{1}}",
      footer_text: undefined,
      example_params: ["Maria"],
    });
    // Fica: a revisão da Meta não aparece na lista na hora.
    expect(avisos.success).toHaveBeenCalledWith(
      'Modelo "confirmacao" enviado para a revisão da Meta, que pode levar até 24 horas.',
    );
  });

  it("nome inválido avisa no campo enquanto se digita", () => {
    render(<TemplateFormDialog open onOpenChange={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "1abc" } });
    expect(screen.getByLabelText("Nome")).toHaveAttribute("aria-invalid", "true");
  });
});

describe("TemplatesTab: os modelos do WhatsApp", () => {
  it("lista na Tabela, com a revisão em texto e a categoria em português", () => {
    banco.modelos = {
      provider: "meta_official",
      templates: [{ id: "1", name: "retomada", status: "APPROVED", category: "UTILITY", language: "pt_BR", body_text: "Oi", param_count: 0 }],
    };
    render(comRotas(<TemplatesTab />));
    const tabela = screen.getByRole("table", { name: "Modelos do WhatsApp" });
    expect(within(tabela).getByText("retomada")).toBeInTheDocument();
    expect(within(tabela).getByText("Aprovado")).toBeInTheDocument();
    expect(within(tabela).getByText("Utilidade")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Modelos do WhatsApp" })).toBeInTheDocument();
  });

  it("o título não diz 'aprovados': a lista traz também os em revisão e os rejeitados", () => {
    banco.modelos = {
      provider: "meta_official",
      templates: [
        { id: "1", name: "retomada", status: "APPROVED", category: "UTILITY", language: "pt_BR", body_text: "Oi", param_count: 0 },
        { id: "2", name: "oferta", status: "PENDING", category: "MARKETING", language: "pt_BR", body_text: "Oi", param_count: 0 },
        { id: "3", name: "cobranca", status: "REJECTED", category: "UTILITY", language: "pt_BR", body_text: "Oi", param_count: 0 },
      ],
    };
    render(comRotas(<TemplatesTab />));
    const tabela = screen.getByRole("table", { name: "Modelos do WhatsApp" });
    expect(within(tabela).getByText("Em revisão")).toBeInTheDocument();
    expect(within(tabela).getByText("Rejeitado")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /aprovados/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("table", { name: /aprovados/i })).not.toBeInTheDocument();
  });

  it("o texto do modelo usa a classe dele (duas linhas, de 220 a 420 px), com o texto inteiro no title", () => {
    banco.modelos = {
      provider: "meta_official",
      templates: [{ id: "1", name: "retomada", status: "APPROVED", category: "UTILITY", language: "pt_BR", body_text: "Oi, tudo bem?", param_count: 0 }],
    };
    render(comRotas(<TemplatesTab />));
    const texto = within(screen.getByRole("table", { name: "Modelos do WhatsApp" })).getByText("Oi, tudo bem?");
    expect(texto.className).toMatch(/textoDoModelo/);
    expect(texto).toHaveAttribute("title", "Oi, tudo bem?");
  });

  it("com dois números, a lista é a do escolhido, e o modelo novo vai para ele", async () => {
    banco.setup = { temProvedorOficial: true, contasAtivas: [META, ZERNIO, conta({ id: "e1", provider: "evolution", label: "Celular" })] };
    render(comRotas(<TemplatesTab />));
    expect(opcoesDe("Número")).toEqual(["Vendas", "Loja"]);
    expect(banco.modelosDe.at(-1)).toEqual([true, "meta-1"]);
    escolher("Número", "zernio-1");
    expect(banco.modelosDe.at(-1)).toEqual([true, "zernio-1"]);
    fireEvent.click(screen.getByTestId("modelo-novo"));
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "aviso" } });
    fireEvent.change(screen.getByLabelText("Texto"), { target: { value: "Loja aberta." } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Criar modelo" }));
    });
    expect(banco.criarModelo).toHaveBeenCalledWith(expect.objectContaining({ name: "aviso", conta: "zernio-1" }));
  });

  it("com um número só, não pergunta qual", () => {
    banco.setup = { temProvedorOficial: true, contasAtivas: [META] };
    render(comRotas(<TemplatesTab />));
    expect(screen.queryByLabelText("Número")).not.toBeInTheDocument();
    expect(banco.modelosDe.at(-1)).toEqual([true, undefined]);
  });

  it("'Novo modelo' abre a janela", () => {
    render(comRotas(<TemplatesTab />));
    fireEvent.click(screen.getByTestId("modelo-novo"));
    expect(screen.getByTestId("modelo-janela")).toBeInTheDocument();
  });

  it("erro ao ler da Meta: o Aviso com o motivo e o tentar de novo, dentro do error-state", () => {
    banco.modelos = undefined;
    banco.modelosErro = new Error("Token da Meta expirou.");
    render(comRotas(<TemplatesTab />));
    const erro = screen.getByTestId("error-state");
    expect(within(erro).getByRole("alert")).toHaveTextContent("Token da Meta expirou.");
    expect(within(erro).getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  it("canal sem modelos: diz o porquê, sem 'Templates', compacto e sem o esboço de lista carregando", () => {
    banco.modelos = undefined;
    render(comRotas(<TemplatesTab />));
    const bloqueio = screen.getByTestId("modelos-sem-provedor");
    expect(bloqueio).toHaveTextContent("Modelos não valem para o seu canal");
    expect(document.body.textContent).not.toMatch(/template/i);
    expect(bloqueio.querySelector("[data-forma]")).toBeNull();
    expect(bloqueio.firstElementChild?.className).toMatch(/compacto/);
  });
});

describe("TemplateDraftsList: os rascunhos do kit", () => {
  it("na Tabela, com a categoria legível, o 'Enviar para aprovação' à vista e o menu da linha", async () => {
    banco.rascunhos = [RASCUNHO];
    render(<TemplateDraftsList />);
    expect(screen.getByTestId("template-drafts")).toBeInTheDocument();
    const linha = screen.getAllByTestId("template-draft-boas_vindas")[0];
    expect(within(linha).getByText("Utilidade")).toBeInTheDocument();
    expect(within(linha).queryByText("UTILITY")).not.toBeInTheDocument();
    const enviar = within(linha).getByRole("button", { name: "Enviar para aprovação o modelo boas_vindas" });
    expect(enviar).toHaveTextContent("Enviar para aprovação");
    expect(enviar.closest("td")).toHaveAttribute("data-coluna", "enviar");
    // No "..." fica só o apagar: a ação principal saiu dele.
    expect(await itensDoMenu("Ações para boas_vindas")).toEqual(["Apagar rascunho"]);
  });

  it("o texto do modelo sob o nome usa a classe do texto do modelo", () => {
    banco.rascunhos = [RASCUNHO];
    render(<TemplateDraftsList />);
    expect(screen.getByText("Olá {{1}}!").className).toMatch(/textoDoModelo/);
  });

  it("enviar para aprovação pelo botão da linha, sem aviso de sucesso (a situação muda na linha)", async () => {
    banco.rascunhos = [RASCUNHO];
    render(<TemplateDraftsList />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("template-draft-enviar-boas_vindas"));
    });
    expect(banco.enviarRascunho).toHaveBeenCalledWith(RASCUNHO);
    expect(avisos.success).not.toHaveBeenCalled();
  });

  it("a falha ao enviar avisa", async () => {
    banco.rascunhos = [RASCUNHO];
    banco.enviarRascunho = vi.fn().mockRejectedValue(new Error("A Meta recusou o nome."));
    render(<TemplateDraftsList />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("template-draft-enviar-boas_vindas"));
    });
    expect(avisos.error).toHaveBeenCalledWith("A Meta recusou o nome.");
  });

  it("sem provedor oficial, o botão trava (o topo diz o porquê); já enviado, não tem botão", () => {
    banco.setup = { temProvedorOficial: false };
    banco.rascunhos = [RASCUNHO, { ...RASCUNHO, id: "r2", name: "enviado", status: "submitted" }];
    render(<TemplateDraftsList />);
    expect(screen.getByTestId("template-draft-enviar-boas_vindas")).toBeDisabled();
    expect(screen.getByTestId("template-drafts")).toHaveTextContent("Para enviar para aprovação, conecte a API Oficial da Meta ou o Zernio.");
    expect(screen.queryByTestId("template-draft-enviar-enviado")).not.toBeInTheDocument();
  });

  it("enquanto um vai, ele gira e as outras linhas esperam", () => {
    banco.rascunhos = [RASCUNHO, { ...RASCUNHO, id: "r2", name: "lembrete" }];
    banco.enviandoRascunho = { id: "r1" };
    render(<TemplateDraftsList />);
    expect(screen.getByTestId("template-draft-enviar-boas_vindas")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByTestId("template-draft-enviar-boas_vindas")).not.toBeDisabled();
    expect(screen.getByTestId("template-draft-enviar-lembrete")).toBeDisabled();
  });

  it("no celular, o 'Enviar' fica no lado do item, sob a situação, com o mesmo nome para o leitor de tela", async () => {
    noCelular();
    banco.rascunhos = [RASCUNHO];
    render(<TemplateDraftsList />);
    const item = screen.getByRole("list", { name: "Rascunhos do kit inicial" });
    const enviar = within(item).getByRole("button", { name: "Enviar para aprovação o modelo boas_vindas" });
    expect(enviar).toHaveTextContent(/^Enviar$/);
    const lado = enviar.closest("[class*='ladoDaLinha']") as HTMLElement;
    expect(lado).not.toBeNull();
    expect(within(lado).getByText("Rascunho")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(enviar);
    });
    expect(banco.enviarRascunho).toHaveBeenCalledWith(RASCUNHO);
  });

  it("apagar pede confirmação: Voltar não apaga; confirmar apaga sem aviso de sucesso", async () => {
    banco.rascunhos = [RASCUNHO];
    render(<TemplateDraftsList />);
    await escolherNoMenu("Ações para boas_vindas", "Apagar rascunho");
    const pergunta = await screen.findByTestId("template-draft-apagar-confirmar");
    expect(within(pergunta).getByText("Apagar o rascunho boas_vindas?")).toBeInTheDocument();
    fireEvent.click(within(pergunta).getByRole("button", { name: "Voltar" }));
    await waitFor(() => expect(screen.queryByTestId("template-draft-apagar-confirmar")).not.toBeInTheDocument());
    expect(banco.apagarRascunho).not.toHaveBeenCalled();

    await escolherNoMenu("Ações para boas_vindas", "Apagar rascunho");
    await act(async () => {
      fireEvent.click(await screen.findByTestId("template-draft-apagar-confirmar-sim"));
    });
    expect(banco.apagarRascunho).toHaveBeenCalledWith("r1");
    expect(avisos.success).not.toHaveBeenCalled();
  });

  it("apagar que falha: avisa e a pergunta fica aberta", async () => {
    banco.rascunhos = [RASCUNHO];
    banco.apagarRascunho = vi.fn().mockRejectedValue(new Error("Sem permissão."));
    render(<TemplateDraftsList />);
    await escolherNoMenu("Ações para boas_vindas", "Apagar rascunho");
    await act(async () => {
      fireEvent.click(await screen.findByTestId("template-draft-apagar-confirmar-sim"));
    });
    expect(avisos.error).toHaveBeenCalledWith("Sem permissão.");
    expect(screen.getByTestId("template-draft-apagar-confirmar")).toBeInTheDocument();
  });

});

describe("Campanhas.module.css", () => {
  const css = lerCss("components/campaigns/Campanhas.module.css");

  it("o texto do modelo quebra em até duas linhas, de 220 a 420 px (não empurra a tabela)", () => {
    const regra = bloco(css, ".textoDoModelo");
    expect(regra).toMatch(/white-space: normal;/);
    expect(regra).toMatch(/min-width: 220px;/);
    expect(regra).toMatch(/max-width: 420px;/);
    expect(regra).toMatch(/-webkit-line-clamp: 2;/);
  });

  it("a linha de apoio (o provedor sob o canal) não tem largura mínima: não alarga a coluna Canal", () => {
    const regra = bloco(css, ".celulaApoio");
    expect(regra).not.toMatch(/min-width/);
    expect(regra).not.toMatch(/line-clamp/);
  });

  it("o erro do rascunho quebra linha em vez de vazar por cima das outras colunas", () => {
    const regra = bloco(css, ".celulaErro");
    expect(regra).toMatch(/white-space: normal;/);
    expect(regra).toMatch(/overflow-wrap: anywhere;/);
  });

  it("no celular, a situação e a ação principal empilhadas no lado do item", () => {
    expect(bloco(css, ".ladoDaLinha")).toMatch(/justify-items: end;/);
  });
});
