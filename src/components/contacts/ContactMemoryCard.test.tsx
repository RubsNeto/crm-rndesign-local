import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { memoriaVazia, type MemoriaDoLead } from "@/lib/clientMemory";
import { ContactMemoryCard } from "./ContactMemoryCard";

const memoria = vi.hoisted(() => ({ atual: null as MemoriaDoLead | null, falhou: false, recarregar: vi.fn() }));

vi.mock("@/hooks/useClientMemory", () => ({
  useClientMemory: () => ({ data: memoria.atual, isError: memoria.falhou, isFetching: false, refetch: memoria.recarregar }),
  useConfirmMemoryField: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

function comNota(score: number | null): MemoriaDoLead {
  const base = memoriaVazia();
  return { ...base, sales_intelligence: { ...base.sales_intelligence, score } };
}

describe("ContactMemoryCard: a leitura que falha (TRV-17)", () => {
  it("diz que não carregou e tenta de novo, em vez de ficar no esqueleto", () => {
    memoria.atual = null;
    memoria.falhou = true;
    render(<ContactMemoryCard contactId="c1" />);
    expect(screen.getByTestId("error-state")).toHaveTextContent("Não foi possível carregar o que a IA sabe");
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(memoria.recarregar).toHaveBeenCalled();
    memoria.falhou = false;
  });
});

describe("ContactMemoryCard: o número da IA", () => {
  it("vira \"Qualificação da IA: 82\", sem \"Score\" (a pontuação é outra coisa)", () => {
    memoria.atual = comNota(82);
    render(<ContactMemoryCard contactId="c1" />);
    expect(screen.getByTestId("memory-score")).toHaveTextContent("Qualificação da IA: 82");
    expect(screen.getByTestId("contact-memory")).not.toHaveTextContent(/score/i);
  });

  it("sem qualificação da IA, o selo não aparece", () => {
    memoria.atual = comNota(null);
    render(<ContactMemoryCard contactId="c1" />);
    expect(screen.queryByTestId("memory-score")).toBeNull();
  });
});
