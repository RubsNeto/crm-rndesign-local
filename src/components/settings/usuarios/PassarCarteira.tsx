import { useState } from "react";
import { Aviso, Botao, CampoDeEscolha, Esqueleto } from "@/components/via";
import { classesCampo } from "@/components/via/Campo";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCarteiraDe, useConvites, type TeamMember, type useTeamManagement } from "@/hooks/useTeamManagement";
import { resumoDaCarteira } from "./carteira";

const NINGUEM = "ninguem";
const MANTER = "manter";

export interface PedidoDeCarteira {
  acao: "desativar" | "repassar";
  membro: TeamMember;
}

/**
 * Desativar alguém ou só passar os clientes adiante. Quem tem clientes no nome não sai sem
 * a escolha de quem fica com eles: a resposta não vem marcada, porque nenhuma serve para todos.
 */
export function PassarCarteira({
  pedido,
  equipe,
  aoFechar,
  deactivateMember,
  passarClientes,
}: {
  pedido: PedidoDeCarteira | null;
  /** Quem pode receber: a equipe ativa. */
  equipe: Pick<TeamMember, "id" | "full_name">[];
  aoFechar: () => void;
} & Pick<ReturnType<typeof useTeamManagement>, "deactivateMember" | "passarClientes">) {
  return (
    <AlertDialog open={!!pedido} onOpenChange={(abrir) => !abrir && aoFechar()}>
      <AlertDialogContent data-testid="passar-carteira">
        {pedido ? (
          <Conteudo
            key={`${pedido.acao}-${pedido.membro.id}`}
            pedido={pedido}
            equipe={equipe}
            aoFechar={aoFechar}
            deactivateMember={deactivateMember}
            passarClientes={passarClientes}
          />
        ) : null}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Conteudo({
  pedido: { acao, membro },
  equipe,
  aoFechar,
  deactivateMember,
  passarClientes,
}: Omit<Parameters<typeof PassarCarteira>[0], "pedido"> & { pedido: PedidoDeCarteira }) {
  const { data: carteira, isLoading, isError } = useCarteiraDe(membro.id);
  const { data: convites } = useConvites();
  const convitesDela = convites?.filter((c) => c.convidado_por === membro.id).length ?? 0;
  const [escolha, setEscolha] = useState("");
  const nome = membro.full_name?.trim() || membro.email;
  const desativando = acao === "desativar";
  const resumo = carteira ? resumoDaCarteira(carteira) : "";
  // Sem conseguir contar, pergunta do mesmo jeito: melhor uma pergunta a mais do que cliente esquecido.
  const pergunta = isError || resumo !== "";
  const pronto = !isLoading && (pergunta ? escolha !== "" : desativando);
  const salvando = deactivateMember.isPending || passarClientes.isPending;

  const confirmar = () => {
    const opcoes = { onSuccess: aoFechar };
    const herdeiro = escolha === NINGUEM ? null : escolha;
    if (!desativando) passarClientes.mutate({ userId: membro.id, herdeiro }, opcoes);
    else if (!pergunta || escolha === MANTER) deactivateMember.mutate({ userId: membro.id }, opcoes);
    else deactivateMember.mutate({ userId: membro.id, herdeiro }, opcoes);
  };

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>{desativando ? "Desativar esta pessoa?" : `Passar os clientes de ${nome}`}</AlertDialogTitle>
        <AlertDialogDescription>
          {desativando
            ? [
                `${nome} perde o acesso na hora e sai da plataforma. Você pode reativar depois.`,
                convitesDela === 1 ? "O convite que mandou e ainda não foi usado é cancelado." : null,
                convitesDela > 1 ? `Os ${convitesDela} convites que mandou e ainda não foram usados são cancelados.` : null,
              ].filter(Boolean).join(" ")
            : "Clientes, negócios abertos, conversas, tarefas e reuniões marcadas mudam de responsável juntos."}
        </AlertDialogDescription>
      </AlertDialogHeader>

      {isLoading ? (
        <Esqueleto forma="bloco" altura={72} raio="item" rotulo="Contando os clientes" />
      ) : pergunta ? (
        <CampoDeEscolha
          id="carteira-destino"
          rotulo="Quem fica com os clientes?"
          dica={resumo ? `No nome de ${nome}: ${resumo}.` : undefined}
        >
          <Select value={escolha} onValueChange={setEscolha}>
            <SelectTrigger
              id="carteira-destino"
              className={classesCampo.gatilho}
              aria-describedby={resumo ? "carteira-destino-dica" : undefined}
            >
              <SelectValue placeholder="Escolha" />
            </SelectTrigger>
            <SelectContent>
              {equipe.filter((p) => p.id !== membro.id).map((p) => (
                <SelectItem key={p.id} value={p.id}>{p.full_name}</SelectItem>
              ))}
              <SelectItem value={NINGUEM}>Ninguém, ficam sem responsável</SelectItem>
              {desativando ? <SelectItem value={MANTER}>{`Manter no nome de ${nome}`}</SelectItem> : null}
            </SelectContent>
          </Select>
        </CampoDeEscolha>
      ) : desativando ? null : (
        <Aviso tom="info" compacto>{`${nome} não tem clientes, negócios abertos, conversas nem tarefas.`}</Aviso>
      )}

      <AlertDialogFooter>
        <AlertDialogCancel disabled={salvando}>Voltar</AlertDialogCancel>
        <Botao
          variante={desativando ? "perigo" : "principal"}
          disabled={!pronto}
          carregando={salvando}
          onClick={confirmar}
          data-testid="passar-carteira-confirmar"
        >
          {desativando ? "Desativar" : "Passar os clientes"}
        </Botao>
      </AlertDialogFooter>
    </>
  );
}
