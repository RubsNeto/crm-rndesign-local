import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import {
  pontosDoContato, reler, telasDaEmpresa, telasDaImportacao, telasDoContato, telasDoEmail, telasDoNegocio,
} from "./releitura";

const comoNoApp = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: false } } });

describe("reler", () => {
  it("só termina com o que está na tela já lido de novo", async () => {
    const cliente = comoNoApp();
    let soltar: (v: string) => void = () => {};
    const ler = vi.fn(() => new Promise<string>((ok) => { soltar = ok; }));
    cliente.setQueryData(["deals", "org-1"], "antes");
    const naTela = new QueryObserver(cliente, { queryKey: ["deals", "org-1"], queryFn: ler });
    const sair = naTela.subscribe(() => {});

    let terminou = false;
    const fim = reler(cliente, [["deals", "org-1"]]).then(() => { terminou = true; });
    await new Promise((r) => setTimeout(r, 20));
    expect(ler).toHaveBeenCalledTimes(1);
    expect(terminou).toBe(false);

    soltar("depois");
    await fim;
    expect(cliente.getQueryData(["deals", "org-1"])).toBe("depois");
    sair();
  });

  it("o que está fora da tela fica marcado, sem ler agora", async () => {
    const cliente = comoNoApp();
    cliente.setQueryData(["companies", "org-1"], []);
    await reler(cliente, [["companies", "org-1"]]);
    expect(cliente.getQueryState(["companies", "org-1"])?.isInvalidated).toBe(true);
  });

  it("a releitura que falha não vira erro da gravação (que deu certo)", async () => {
    const cliente = comoNoApp();
    cliente.setQueryData(["deals", "org-1"], "antes");
    const naTela = new QueryObserver(cliente, { queryKey: ["deals", "org-1"], queryFn: () => Promise.reject(new Error("rede")) });
    const sair = naTela.subscribe(() => {});
    await expect(reler(cliente, [["deals", "org-1"]])).resolves.toBeDefined();
    sair();
  });
});

describe("onde cada coisa aparece", () => {
  it("o negócio: a lista, ele mesmo, os históricos, a empresa, Tarefas e Produtos", () => {
    expect(telasDoNegocio("org-1", "d1")).toEqual([
      ["deals", "org-1"], ["deal", "d1"], ["deal_timeline"], ["contact_timeline"], ["company-deals"],
      ["activities", "org-1"], ["product-metrics", "org-1"],
    ]);
    // Criado ou apagado, não há ficha aberta para reler.
    expect(telasDoNegocio("org-1")).not.toContainEqual(["deal", undefined]);
  });

  it("os pontos do contato: a lista, a ficha e de onde eles vieram", () => {
    expect(pontosDoContato("org-1")).toEqual([["contacts", "org-1"], ["contact"], ["score-history"]]);
  });

  it("a empresa: o nome dela aparece no contato, no negócio, na tarefa e na busca dos formulários", () => {
    const chaves = telasDaEmpresa("org-1", "e1").map((c) => c[0]);
    expect(chaves).toEqual([
      "companies", "company", "busca-de-empresas", "contacts", "contact", "busca-de-contatos", "deals", "deal", "activities",
    ]);
    expect(telasDaEmpresa("org-1").map((c) => c[0])).not.toContain("company");
  });

  it("a importação: tudo o que ela cria ou o desfazer apaga, cada leitura uma vez", () => {
    const chaves = telasDaImportacao("org-1").map((c) => JSON.stringify(c));
    expect(new Set(chaves).size).toBe(chaves.length);
    for (const chave of [
      ["imports", "org-1"], ["crm-connections", "org-1"], ["reports", "org-1"], ["tags", "org-1"],
      ["custom-field-definitions", "org-1"], ["contact-sources", "org-1"], ["company"],
      ...telasDoContato("org-1"), ...telasDaEmpresa("org-1"), ...telasDoNegocio("org-1"),
    ]) expect(chaves).toContain(JSON.stringify(chave));
  });

  it("o e-mail: a conta, a caixa, a conversa aberta e os históricos", () => {
    expect(telasDoEmail("org-1")).toEqual([["email-connection", "org-1"], ["email-threads", "org-1"], ["thread-emails"], ["contact_timeline"], ["deal_timeline"]]);
  });

  it("o contato: com o id, só a ficha dele; sem id (juntou, apagou), todas", () => {
    expect(telasDoContato("org-1", "c1")).toContainEqual(["contact", "c1"]);
    expect(telasDoContato("org-1")).toContainEqual(["contact"]);
    for (const chave of [["deals", "org-1"], ["conversations", "org-1"], ["appointments", "org-1"], ["contact_timeline"]]) {
      expect(telasDoContato("org-1", "c1")).toContainEqual(chave);
    }
  });
});
