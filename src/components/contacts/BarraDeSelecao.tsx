import { useState } from "react";
import { toast } from "sonner";
import { ArrowRightLeft, Tag as IconeDeTag, Trash2, X } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Botao, BotaoIcone, type Classes } from "@/components/via";
import { useExcluirContatos, useMarcarComTag, useTirarTag } from "@/hooks/useContatosEmLote";
import { useTags, type Tag } from "@/hooks/useTags";
import { textoDoErro } from "@/lib/erroNaTela";
import { contagemDeContatos } from "./contato";
import estilos from "./BarraDeSelecao.module.css";

const s = estilos as Classes<"barra" | "quantos" | "divisor" | "tags" | "tag" | "ponto" | "nome" | "semTags">;
const ICONE = { size: 16, strokeWidth: 1.5 } as const;

interface Props {
  ids: readonly string[];
  /** Marca todos os da lista, também os que ainda não rolaram. Sem ele, já estão todos marcados. */
  aoMarcarTodos?: () => void;
  marcandoTodos?: boolean;
  /** Abre a janela de passar para outra pessoa. Sem ele, quem está na tela não passa clientes. */
  aoPassar?: () => void;
  aoLimpar: () => void;
  /** Abre as Tags, para quem ainda não criou nenhuma. Os marcados continuam marcados na volta. */
  aoCriarTag: () => void;
}

/** O que dá para fazer com os contatos marcados na lista: pôr uma tag, passar para alguém e excluir. */
export function BarraDeSelecao({ ids, aoMarcarTodos, marcandoTodos = false, aoPassar, aoLimpar, aoCriarTag }: Props) {
  const [confirmando, setConfirmando] = useState(false);
  const excluir = useExcluirContatos();
  const quantos = ids.length;

  // Sem aviso de sucesso: as linhas somem da lista. Se alguma ficou, ele diz quantas.
  const aoExcluir = async () => {
    try {
      const fora = (await excluir.mutateAsync(ids)).length;
      if (fora < quantos) {
        toast.error(`${fora.toLocaleString("pt-BR")} de ${contagemDeContatos(quantos)} saíram. Confira a lista antes de tentar de novo.`);
      }
      aoLimpar();
    } catch (error) {
      toast.error(textoDoErro(error, "Não foi possível excluir todos. Confira a lista e tente de novo.", "Não foi possível excluir"));
    } finally {
      setConfirmando(false);
    }
  };

  return (
    <div className={s.barra} role="region" aria-label="Contatos marcados" data-barra-do-pe="" data-testid="contatos-barra">
      <p className={s.quantos} role="status">
        {quantos.toLocaleString("pt-BR")} {quantos === 1 ? "marcado" : "marcados"}
      </p>
      {aoMarcarTodos ? (
        <Botao variante="discreto" tamanho="compacto" onClick={aoMarcarTodos} carregando={marcandoTodos} data-testid="contatos-marcar-todos">
          Marcar todos
        </Botao>
      ) : null}
      <span className={s.divisor} aria-hidden="true" />
      <PorTag ids={ids} aoCriar={aoCriarTag} />
      {aoPassar ? (
        <Botao variante="discreto" tamanho="compacto" icone={<ArrowRightLeft {...ICONE} />} onClick={aoPassar} data-testid="contatos-passar">
          Passar
        </Botao>
      ) : null}
      <Botao variante="discreto" tamanho="compacto" icone={<Trash2 {...ICONE} />} onClick={() => setConfirmando(true)} data-testid="contatos-excluir">
        Excluir
      </Botao>
      <BotaoIcone rotulo="Desmarcar" variante="discreto" tamanho="compacto" ladoDica="cima" icone={<X size={18} strokeWidth={1.5} />} onClick={aoLimpar} data-testid="contatos-desmarcar" />

      <AlertDialog open={confirmando} onOpenChange={(abrir) => !excluir.isPending && setConfirmando(abrir)}>
        <AlertDialogContent data-testid="contatos-excluir-confirmar">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {contagemDeContatos(quantos)}?</AlertDialogTitle>
            <AlertDialogDescription>
              {quantos === 1 ? "O contato sai" : "Os contatos saem"} da lista permanentemente. Negócios, reuniões, atividades
              e conversas continuam, sem o contato. Tags, grupos, sequências de e-mail, pontuação e mensagens agendadas são
              apagados junto. A ação fica registrada na auditoria.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={excluir.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              data-testid="contatos-excluir-sim"
              disabled={excluir.isPending}
              // A janela fica até terminar: muitos contatos levam alguns segundos.
              onClick={(e) => {
                e.preventDefault();
                void aoExcluir();
              }}
            >
              {excluir.isPending ? "Excluindo…" : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** O botão "Tag": escolher uma põe em todos os marcados, e o aviso traz o "Desfazer". */
function PorTag({ ids, aoCriar }: { ids: readonly string[]; aoCriar: () => void }) {
  const { data: tags = [] } = useTags();
  const [aberto, setAberto] = useState(false);
  const marcar = useMarcarComTag();
  const tirar = useTirarTag();

  const desfazer = async (tag: Tag, de: readonly string[]) => {
    try {
      await tirar.mutateAsync({ ids: de, tag: tag.id });
    } catch (error) {
      toast.error(textoDoErro(error, "Não foi possível desfazer. Tente de novo.", "Não foi possível desfazer"));
    }
  };

  const escolher = async (tag: Tag) => {
    try {
      const novos = await marcar.mutateAsync({ ids, tag: tag.id });
      setAberto(false);
      if (novos.length === 0) toast.info(`Todos já tinham a tag "${tag.name}".`);
      else {
        toast.success(`Tag "${tag.name}" em ${contagemDeContatos(novos.length)}.`, {
          action: { label: "Desfazer", onClick: () => void desfazer(tag, novos) },
        });
      }
    } catch (error) {
      toast.error(textoDoErro(error, "Não foi possível pôr a tag. Tente de novo.", "Não foi possível pôr a tag"));
    }
  };

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Botao variante="discreto" tamanho="compacto" icone={<IconeDeTag {...ICONE} />} data-testid="contatos-tag">
          Tag
        </Botao>
      </PopoverTrigger>
      <PopoverContent className="w-60 p-2" side="top" align="center" data-testid="contatos-tags">
        {tags.length === 0 ? (
          <div className={s.semTags}>
            <p>Nenhuma tag criada ainda.</p>
            <Botao variante="contorno" tamanho="compacto" onClick={aoCriar} data-testid="contatos-criar-tag">
              Criar uma tag
            </Botao>
          </div>
        ) : (
          <div className={s.tags}>
            {tags.map((tag) => (
              <button key={tag.id} type="button" className={s.tag} disabled={marcar.isPending} onClick={() => void escolher(tag)}>
                <span className={s.ponto} style={{ background: tag.color }} aria-hidden="true" />
                <span className={s.nome}>{tag.name}</span>
              </button>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
