import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import type { JaExistem } from "@/hooks/useContacts";
import { toCsv } from "@/lib/csv";
import { csvDoExcel } from "@/test/arquivoDeTeste";
import { ContactImportDialog } from "./ContactImportDialog";

/** A importação por arquivo: o que entra, o que fica de fora e por quê. */

const { banco } = vi.hoisted(() => ({
  banco: {
    jaExistem: undefined as JaExistem | undefined, isError: false,
    perguntar: vi.fn(), importar: vi.fn(), refetch: vi.fn(),
  },
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/ui/select", () => import("@/test/selectDeTeste"));
vi.mock("@/hooks/useContacts", async (original) => ({
  ...(await original<typeof import("@/hooks/useContacts")>()),
  useImportContacts: () => ({ mutateAsync: banco.importar, isPending: false }),
  useJaExistem: (emails: string[], telefones: string[]) => {
    banco.perguntar(emails, telefones);
    return { data: banco.jaExistem, isError: banco.isError, refetch: banco.refetch };
  },
}));

async function enviarArquivo(arquivo: File) {
  render(<ContactImportDialog open onOpenChange={vi.fn()} />);
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [arquivo] } });
  await screen.findByText("base.csv");
}
const enviar = (...linhas: string[]) =>
  enviarArquivo(new File([["Nome;E-mail;WhatsApp", ...linhas].join("\n")], "base.csv", { type: "text/csv" }));
const motivos = () =>
  within(screen.getByRole("table")).getAllByRole("row").slice(1).map((l) => within(l).getAllByRole("cell").map((c) => c.textContent));
const importar = () => screen.getByRole("button", { name: /^(Importar|Conferindo)/ });

beforeEach(() => {
  Object.assign(banco, { jaExistem: { emails: new Set(), telefones: new Set() }, isError: false });
  banco.perguntar.mockClear();
  banco.refetch.mockClear();
  banco.importar.mockReset().mockResolvedValue({ inserted: 1 });
  vi.mocked(toast.success).mockClear();
});

describe("ContactImportDialog", () => {
  it("pergunta ao servidor pelos e-mails e telefones do arquivo, cada um uma vez", async () => {
    await enviar("Ana;ana@x.com;5511", "Bia;bia@x.com;5512", "Ana de novo;ana@x.com;");
    expect(banco.perguntar).toHaveBeenLastCalledWith(["ana@x.com", "bia@x.com"], ["5511", "5512"]);
  });

  it("quem já está na base fica de fora, com o motivo, e o resto entra", async () => {
    banco.jaExistem = { emails: new Set(["ana@x.com"]), telefones: new Set(["5512"]) };
    await enviar("Ana;ana@x.com;5511", "Bia;;5512", "Caio;caio@x.com;5513");
    expect(motivos()).toEqual([
      ["2", 'Já existe um contato com o e-mail "ana@x.com".'],
      ["3", 'Já existe um contato com o telefone "5512".'],
    ]);
    expect(importar()).toHaveTextContent("Importar 1 contato(s)");
    await act(async () => void fireEvent.click(importar()));
    expect(banco.importar).toHaveBeenCalledWith([{ first_name: "Caio", email: "caio@x.com", whatsapp_phone: "5513" }]);
  });

  it("o repetido dentro do arquivo não derruba a importação inteira: entra o primeiro", async () => {
    await enviar("Ana;ana@x.com;5511", "Ana Souza;ANA@x.com;", "Outra;outra@x.com;5511", "Bia;;5512");
    expect(motivos()).toEqual([
      ["3", "Repetido no arquivo: é o mesmo contato da linha 2."],
      ["4", "Repetido no arquivo: é o mesmo contato da linha 2."],
    ]);
    expect(importar()).toHaveTextContent("Importar 2 contato(s)");
  });

  it("enquanto o servidor confere, não importa", async () => {
    banco.jaExistem = undefined;
    await enviar("Ana;ana@x.com;5511");
    expect(importar()).toHaveTextContent("Conferindo…");
    expect(importar()).toBeDisabled();
  });

  it("se a conferência falha, avisa e deixa tentar de novo", async () => {
    banco.jaExistem = undefined;
    banco.isError = true;
    await enviar("Ana;ana@x.com;5511");
    expect(screen.getByRole("alert")).toHaveTextContent("Não deu para conferir quem já está na base.");
    expect(importar()).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(banco.refetch).toHaveBeenCalled();
  });

  it("o status da lista exportada volta: com o nome da tela, sem ligar para caixa e acento", async () => {
    const escritos = ["Cliente", "PERDIDO", "prospect", "Lead", "churned", "customer"];
    await enviarArquivo(new File([
      toCsv(["Nome", "Status", "Pontuação"], escritos.map((status, i) => [`P${i}`, status, 10])),
    ], "base.csv"));
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    await act(async () => void fireEvent.click(importar()));
    expect(banco.importar.mock.calls[0][0].map((c: { status: string }) => c.status))
      .toEqual(["customer", "churned", "prospect", "lead", "churned", "customer"]);
  });

  it("a origem da lista exportada volta a ser a que o CRM grava, e a que a equipe escreveu fica como está", async () => {
    await enviarArquivo(new File([toCsv(["Nome", "Origem"], [["Ana", "Anúncio na Meta"], ["Eva", "Feira de maio"]])], "base.csv"));
    await act(async () => void fireEvent.click(importar()));
    expect(banco.importar.mock.calls[0][0].map((c: { source: string }) => c.source)).toEqual(["meta_ads", "Feira de maio"]);
  });

  it("status que não existe: a mensagem diz os nomes da tela", async () => {
    await enviarArquivo(new File(["Nome;Status\nAna;Ativo"], "base.csv"));
    expect(motivos()).toEqual([["2", 'Status "Ativo" não existe. Use: Lead, Prospect, Cliente, Perdido.']]);
  });

  it("o CSV salvo pelo Excel do Windows entra com os acentos", async () => {
    await enviarArquivo(csvDoExcel("base.csv", "Nome;E-mail\nJoão Conceição;joao@x.com"));
    await act(async () => void fireEvent.click(importar()));
    expect(banco.importar).toHaveBeenCalledWith([{ first_name: "João Conceição", email: "joao@x.com" }]);
  });

  it("arquivo só com nomes importa sem perguntar nada", async () => {
    banco.jaExistem = undefined;
    await enviar("Ana;;");
    expect(banco.perguntar).toHaveBeenLastCalledWith([], []);
    await waitFor(() => expect(importar()).toBeEnabled());
  });
});
