import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { comEnvios, type MensagemNaTela } from "@/lib/mensagensDaConversa";

vi.mock("@/hooks/useLinkDoArquivo", () => ({
  useLinkDoArquivo: (caminho: string) => ({ link: `https://arquivos.exemplo/${caminho}`, falhou: false }),
}));

import { Bolha } from "./Bolha";

/** Uma mensagem no histórico: de quem é, em que pé está e o que fazer quando não saiu. */
const mensagem = (extra: Partial<MensagemNaTela> = {}): MensagemNaTela => ({
  id: "m1", conversation_id: "c1", org_id: "o1", direction: "outbound", type: "text", content: "Oi", media_url: null,
  is_from_ai: false, is_internal_note: false, sent_by: null, provider_message_id: null, scheduled_message_id: null,
  origem: null, anuncio: null, is_demo: false, erro_do_envio: null, status: "sent",
  sent_at: "2026-12-21T13:00:00Z", created_at: "2026-12-21T13:00:00Z", ...extra,
});
const situacao = () => screen.queryByTestId("situacao-da-mensagem");

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-21T13:00:30Z") });
});
afterEach(() => vi.useRealTimers());

describe("Bolha: em que pé está", () => {
  it.each([["sent", "Enviada"], ["delivered", "Entregue"], ["read", "Lida"]])("%s aparece como %s", (status, texto) => {
    render(<Bolha mensagem={mensagem({ status })} />);
    expect(situacao()).toHaveTextContent(texto);
    expect(situacao()).toHaveAttribute("title", texto);
  });

  it("a do cliente não tem situação: ela já chegou", () => {
    render(<Bolha mensagem={mensagem({ direction: "inbound", status: "delivered" })} />);
    expect(situacao()).toBeNull();
  });

  it("a que ainda está saindo diz isso, e sem internet diz que sai quando a conexão voltar", () => {
    const [saindo] = comEnvios([], [{ id: "e1", texto: "Oi", nota: false, quando: "2026-12-21T13:00:00Z", falha: null, semInternet: false }]);
    const { rerender } = render(<Bolha mensagem={saindo} />);
    expect(situacao()).toHaveTextContent("Enviando");
    rerender(<Bolha mensagem={{ ...saindo, soAqui: { ...saindo.soAqui!, semInternet: true } }} />);
    expect(screen.getByText("Sem internet")).toBeInTheDocument();
    expect(situacao()).toHaveTextContent("Sem internet. Sai assim que a conexão voltar");
  });
});

describe("Bolha: quem veio de um anúncio", () => {
  const anuncio = { tipo: "anuncio", titulo: "Consulta grátis", texto: "Só esta semana", link: "https://fb.me/a" };
  const bloco = () => screen.queryByTestId("veio-do-anuncio");

  it("a mensagem mostra o anúncio em que a pessoa tocou, com o link", () => {
    render(<Bolha mensagem={mensagem({ direction: "inbound", content: "Quero saber mais", anuncio })} />);
    expect(bloco()).toHaveTextContent("Veio do anúncioConsulta grátisSó esta semana");
    expect(screen.getByRole("link", { name: "Ver anúncio" })).toHaveAttribute("href", "https://fb.me/a");
    expect(screen.getByText("Quero saber mais")).toBeInTheDocument();
  });

  it("publicação tem o nome dela, e sem link não aparece o que abrir", () => {
    render(<Bolha mensagem={mensagem({ direction: "inbound", anuncio: { ...anuncio, tipo: "publicacao", link: "javascript:alert(1)" } })} />);
    expect(bloco()).toHaveTextContent("Veio da publicação");
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("a nossa mensagem e a do cliente sem anúncio ficam como eram", () => {
    render(<><Bolha mensagem={mensagem({ anuncio })} /><Bolha mensagem={mensagem({ direction: "inbound" })} /></>);
    expect(bloco()).toBeNull();
  });
});

describe("Bolha: a que não saiu", () => {
  const falha = { status: "failed", erro_do_envio: "O número não tem WhatsApp." };
  const tentar = vi.fn();
  beforeEach(() => tentar.mockReset());

  it("diz o motivo e tenta de novo, sem o selo de enviada", () => {
    const m = mensagem(falha);
    render(<Bolha mensagem={m} aoTentarDeNovo={tentar} />);
    expect(screen.getByTestId("mensagem-nao-enviada")).toHaveTextContent("Não enviada. O número não tem WhatsApp.");
    expect(situacao()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(tentar).toHaveBeenCalledWith(m);
    // Ela está no banco: some da conversa só se sair. Apagar é só da que nunca chegou lá.
    expect(screen.queryByRole("button", { name: "Apagar" })).toBeNull();
  });

  it("sem o motivo (envio de antes desta versão), diz só que não saiu", () => {
    render(<Bolha mensagem={mensagem({ status: "failed" })} />);
    expect(screen.getByText("Não enviada")).toBeInTheDocument();
  });

  it.each([
    ["a campanha", { origem: "campanha" }],
    ["o lembrete da reunião", { origem: "lembrete" }],
    ["o áudio da IA", { type: "audio" }],
  ])("%s não se manda de novo por aqui", (_caso, extra) => {
    render(<Bolha mensagem={mensagem({ ...falha, ...extra })} aoTentarDeNovo={tentar} />);
    expect(screen.getByTestId("mensagem-nao-enviada")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull();
  });

  it("a de uma automação se manda de novo: é um texto comum", () => {
    render(<Bolha mensagem={mensagem({ ...falha, scheduled_message_id: "a1", origem: "automacao" })} aoTentarDeNovo={tentar} />);
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  it("a que nem chegou ao servidor é avisada na hora e pode ser apagada", () => {
    const apagar = vi.fn();
    const [m] = comEnvios([], [{ id: "e1", texto: "Oi", nota: false, quando: "2026-12-21T13:00:00Z", falha: "Confira a sua conexão e tente de novo.", semInternet: false }]);
    render(<Bolha mensagem={m} aoTentarDeNovo={tentar} aoApagar={apagar} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Não enviada. Confira a sua conexão e tente de novo.");
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    expect(apagar).toHaveBeenCalledWith("e1");
  });
});

describe("Bolha: de onde veio", () => {
  it.each([
    [{ is_from_ai: true }, "IA"],
    [{ origem: "celular" }, "Pelo celular"],
    [{ origem: "fora" }, "Por fora do CRM"],
    [{ origem: "campanha" }, "Campanha"],
    [{ origem: "lembrete" }, "Lembrete"],
    [{ origem: "automacao" }, "Mensagem automática"],
  ])("%o diz %s", (extra, rotulo) => {
    render(<Bolha mensagem={mensagem(extra)} />);
    expect(screen.getByText(rotulo)).toBeInTheDocument();
  });

  it("a nota interna e a agendada ficam no meio, fora da troca de mensagens", () => {
    const { rerender } = render(<Bolha mensagem={mensagem({ is_internal_note: true, content: "Pediu desconto" })} />);
    expect(screen.getByText("Nota interna")).toBeInTheDocument();
    expect(situacao()).toBeNull();
    rerender(<Bolha mensagem={mensagem({ scheduled_message_id: "a1" })} />);
    expect(screen.getByTestId("msg-agendada-enviada")).toHaveTextContent(/^Mensagem agendada · .*Oi$/);
    rerender(<Bolha mensagem={mensagem({ scheduled_message_id: "a1", origem: "automacao" })} />);
    expect(screen.getByTestId("msg-agendada-enviada")).toHaveTextContent(/^Mensagem automática · .*Oi$/);
  });
});

describe("Bolha: o arquivo", () => {
  const foto = (extra: Partial<MensagemNaTela> = {}) => mensagem({ direction: "inbound", type: "image", content: null, ...extra });

  it("ainda vindo do WhatsApp, diz que está carregando, e desiste depois de 2 minutos", () => {
    render(<Bolha mensagem={foto()} />);
    expect(screen.getByText("Carregando arquivo…")).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(2 * 60_000));
    expect(screen.getByText("O arquivo não pôde ser baixado")).toBeInTheDocument();
  });

  it("numa mensagem antiga, ou na demonstração, não finge que ainda vem", () => {
    const { rerender } = render(<Bolha mensagem={foto({ created_at: "2026-12-20T13:00:00Z" })} />);
    expect(screen.getByText("O arquivo não pôde ser baixado")).toBeInTheDocument();
    rerender(<Bolha key="demo" mensagem={foto({ is_demo: true })} />);
    expect(screen.getByText("O arquivo não pôde ser baixado")).toBeInTheDocument();
  });

  it("a foto abre inteira em outra aba, com a legenda embaixo", () => {
    render(<Bolha mensagem={foto({ media_url: "o1/foto.jpg", content: "O comprovante" })} />);
    expect(screen.getByRole("img", { name: "Imagem da conversa" }).closest("a")).toHaveAttribute("target", "_blank");
    expect(screen.getByText("O comprovante")).toBeInTheDocument();
  });

  it("o documento aparece com o nome que tinha, sem o carimbo do caminho", () => {
    render(<Bolha mensagem={foto({ type: "document", media_url: "o1/1766322000000-or%C3%A7amento%20final.pdf" })} />);
    expect(screen.getByRole("link")).toHaveTextContent("orçamento final.pdf");
  });

  it("o áudio mostra a transcrição, ou que não tem", () => {
    const { rerender } = render(<Bolha mensagem={foto({ type: "audio", media_url: "o1/a.ogg", content: "Quero dois" })} />);
    expect(screen.getByText("Transcrição")).toBeInTheDocument();
    expect(screen.getByText("Quero dois")).toBeInTheDocument();
    rerender(<Bolha mensagem={foto({ type: "audio", media_url: "o1/a.ogg" })} />);
    expect(screen.getByText("Sem transcrição")).toBeInTheDocument();
  });
});

describe("Bolha: os endereços na mensagem", () => {
  it("abrem com um clique, em outra aba, sem levar a pontuação junto", () => {
    render(<Bolha mensagem={mensagem({ content: "Estou aqui: https://maps.google.com/?q=-23.5,-46.6. Vem?" })} />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "https://maps.google.com/?q=-23.5,-46.6");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(link.parentElement).toHaveTextContent("Estou aqui: https://maps.google.com/?q=-23.5,-46.6. Vem?");
  });

  it("só o que é endereço da web vira link", () => {
    render(<Bolha mensagem={mensagem({ content: "javascript:alert(1) <b>oi</b> file:///etc/passwd" })} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("javascript:alert(1) <b>oi</b> file:///etc/passwd")).toBeInTheDocument();
  });
});
