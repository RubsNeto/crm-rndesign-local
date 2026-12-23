import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CampoDeValor, EntradaDeValor } from "./CampoDeValor";

function Campo({ centavos, aoSair }: { centavos?: boolean; aoSair?: () => void }) {
  const [valor, setValor] = useState("");
  return <CampoDeValor id="v" rotulo="Valor (R$)" valor={valor} aoMudar={setValor} centavos={centavos} onBlur={aoSair} />;
}
function Entrada() {
  const [valor, setValor] = useState("");
  return <EntradaDeValor aria-label="Valor (R$)" valor={valor} aoMudar={setValor} />;
}

const campo = () => screen.getByLabelText("Valor (R$)") as HTMLInputElement;
const digitar = (texto: string) => fireEvent.change(campo(), { target: { value: texto } });

describe.each([["CampoDeValor", () => <Campo />], ["EntradaDeValor", () => <Entrada />]])("%s", (_nome, montar) => {
  it("é texto com teclado de número: o type=\"number\" lia \"1.500\" como um e meio", () => {
    render(montar());
    expect(campo()).toHaveAttribute("type", "text");
    expect(campo()).toHaveAttribute("inputmode", "decimal");
    digitar("1.500");
    expect(campo().value).toBe("1.500");
  });

  it("ao sair, o número aparece por extenso", () => {
    render(montar());
    digitar("1.500");
    fireEvent.blur(campo());
    expect(campo().value).toBe("1.500,00");
  });

  it("o que não dá para entender e o negativo ficam como foram digitados", () => {
    render(montar());
    for (const texto of ["mil", "-10", ""]) {
      digitar(texto);
      fireEvent.blur(campo());
      expect(campo().value).toBe(texto);
    }
  });
});

describe("CampoDeValor", () => {
  it("quantidade e taxa: sem centavos à força", () => {
    render(<Campo centavos={false} />);
    digitar("1500");
    fireEvent.blur(campo());
    expect(campo().value).toBe("1.500");
  });

  it("o onBlur de quem usa continua valendo", () => {
    const aoSair = vi.fn();
    render(<Campo aoSair={aoSair} />);
    fireEvent.blur(campo());
    expect(aoSair).toHaveBeenCalledTimes(1);
  });
});
