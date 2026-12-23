import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Aviso, Botao, CampoDeEscolha } from "@/components/via";
import { classesCampo } from "@/components/via/Campo";
import { opcoesDeResponsavel } from "@/components/deals/negocios";
import { SEM_RESPONSAVEL, useIdsDaLista, usePassarContatos, type FiltroDeContatos } from "@/hooks/useListaDeContatos";
import { useMeuAlcance } from "@/hooks/useMeuAlcance";
import { useOrgMembers } from "@/hooks/useOrgMembers";
import { quantosClientes } from "./contato";
import { textoDoErro } from "@/lib/erroNaTela";

const NINGUEM = "ninguem";

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  /** Os filtros da tela agora: vão todos os clientes deles, também os que ainda não rolaram. */
  filtro: FiltroDeContatos;
  /** Os marcados na lista: com eles, vão só esses. */
  marcados?: readonly string[];
  /** Os marcados foram: a lista desmarca. */
  aoPassar?: () => void;
}

/** Passar de uma vez os clientes da lista filtrada: quem recebe vê tudo o que está em aberto deles. */
export function PassarClientes({ aberto, aoFechar, filtro, marcados, aoPassar }: Props) {
  const { eu } = useMeuAlcance();
  const { data: membros } = useOrgMembers();
  const { data: daLista, isFetching, isError, refetch } = useIdsDaLista(filtro, aberto && !marcados);
  const ids = marcados ?? daLista;
  const passar = usePassarContatos();
  const [para, setPara] = useState("");

  useEffect(() => {
    if (aberto) setPara("");
  }, [aberto]);

  // Quem já é o responsável no filtro não aparece como destino.
  const pessoas = useMemo(
    () => opcoesDeResponsavel(membros ?? [], eu).filter((p) => p.id !== filtro.responsavel),
    [membros, eu, filtro.responsavel],
  );
  const nome = membros?.find((m) => m.id === para)?.full_name;
  const quantos = isFetching ? undefined : ids?.length;

  const confirmar = async () => {
    if (!ids?.length || !para) return;
    try {
      const passados = await passar.mutateAsync({ ids: [...ids], para: para === NINGUEM ? null : para });
      if (passados === 0) toast.info(nome ? `Esses clientes já estão com ${nome}.` : "Esses clientes já estão sem responsável.");
      else if (nome) toast.success(`${quantosClientes(passados)} agora com ${nome}.`);
      else toast.success(`${quantosClientes(passados)} sem responsável.`);
      aoFechar();
      aoPassar?.();
    } catch (error) {
      toast.error(textoDoErro(error, "Não foi possível passar os clientes. Tente de novo."));
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(abrir) => !abrir && aoFechar()}>
      <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto" data-testid="passar-clientes">
        <DialogHeader>
          <DialogTitle>{quantos ? `Passar ${quantosClientes(quantos)}` : "Passar clientes"}</DialogTitle>
          <DialogDescription>
            {marcados ? "" : "São os da lista, com os filtros de agora. "}Negócios, conversas e tarefas em aberto vão junto.
          </DialogDescription>
        </DialogHeader>

        {isError && !isFetching ? (
          <Aviso
            tom="erro"
            titulo="Não deu para contar os clientes"
            acao={<Botao variante="contorno" tamanho="compacto" onClick={() => void refetch()}>Tentar de novo</Botao>}
          />
        ) : (
          <CampoDeEscolha id="passar-para" rotulo="Quem fica com eles">
            <Select value={para} onValueChange={setPara}>
              <SelectTrigger id="passar-para" className={classesCampo.gatilho} data-testid="passar-para">
                <SelectValue placeholder="Escolha" />
              </SelectTrigger>
              <SelectContent>
                {pessoas.map((p) => <SelectItem key={p.id} value={p.id}>{p.rotulo}</SelectItem>)}
                {filtro.responsavel === SEM_RESPONSAVEL ? null : <SelectItem value={NINGUEM}>Ninguém por enquanto</SelectItem>}
              </SelectContent>
            </Select>
          </CampoDeEscolha>
        )}

        <DialogFooter className="gap-2">
          <Botao variante="contorno" onClick={aoFechar}>Cancelar</Botao>
          <Botao
            onClick={() => void confirmar()}
            carregando={passar.isPending}
            disabled={!para || !quantos}
            data-testid="passar-confirmar"
          >
            Passar clientes
          </Botao>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
