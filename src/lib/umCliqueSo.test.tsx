import { fireEvent, render, screen } from "@testing-library/react";
import type { FormEvent, ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Botao, BotaoIcone } from "@/components/via";

/** Os dois cliques que o navegador manda num clique duplo, antes de a tela ser desenhada de novo. */
function cliqueDuplo() {
  const botao = screen.getByRole("button", { name: "Agir" });
  fireEvent.click(botao, { detail: 1 });
  fireEvent.click(botao, { detail: 2 });
}

describe("um clique duplo vale um clique só", () => {
  const aoClicar = vi.fn();

  it.each<[string, ReactElement]>([
    ["Botao que carrega", <Botao carregando={false} onClick={aoClicar}>Agir</Botao>],
    ["Botao que trava", <Botao disabled={false} onClick={aoClicar}>Agir</Botao>],
    ["BotaoIcone que carrega", <BotaoIcone rotulo="Agir" icone={null} carregando={false} onClick={aoClicar} />],
    ["Button que trava", <Button disabled={false} onClick={aoClicar}>Agir</Button>],
    ["o botão da confirmação", (
      <AlertDialog open>
        <AlertDialogContent>
          <AlertDialogTitle>Excluir?</AlertDialogTitle>
          <AlertDialogDescription>Não tem volta.</AlertDialogDescription>
          <AlertDialogAction onClick={aoClicar}>Agir</AlertDialogAction>
        </AlertDialogContent>
      </AlertDialog>
    )],
  ])("%s", (_nome, botao) => {
    aoClicar.mockClear();
    render(botao);
    cliqueDuplo();
    expect(aoClicar).toHaveBeenCalledTimes(1);
  });

  it.each<[string, ReactElement]>([
    ["Botao", <Botao type="submit">Agir</Botao>],
    ["Button", <Button type="submit">Agir</Button>],
  ])("%s de formulário envia uma vez, e o clique seguinte volta a valer", (_nome, botao) => {
    const aoEnviar = vi.fn((e: FormEvent) => e.preventDefault());
    render(<form onSubmit={aoEnviar}>{botao}</form>);
    cliqueDuplo();
    expect(aoEnviar).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Agir" }), { detail: 1 });
    expect(aoEnviar).toHaveBeenCalledTimes(2);
  });

  it.each<[string, ReactElement]>([
    ["Botao", <Botao onClick={aoClicar}>Agir</Botao>],
    ["BotaoIcone", <BotaoIcone rotulo="Agir" icone={null} disabled={false} onClick={aoClicar} />],
    ["Button", <Button onClick={aoClicar}>Agir</Button>],
  ])("%s que só navega aceita cliques seguidos (avançar o mês, somar um)", (_nome, botao) => {
    aoClicar.mockClear();
    render(botao);
    cliqueDuplo();
    expect(aoClicar).toHaveBeenCalledTimes(2);
  });
});
