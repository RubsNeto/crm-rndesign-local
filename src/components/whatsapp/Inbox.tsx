import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { MessageCircle } from "lucide-react";
import { Botao, EstadoVazio, Esqueleto } from "@/components/via";
import { ErrorState } from "@/components/ErrorState";
import { ListaEDetalhe } from "@/components/listas/ListaEDetalhe";
import { ConversationList } from "@/components/whatsapp/ConversationList";
import { MessagePanel } from "@/components/whatsapp/MessagePanel";
import { useConversation } from "@/hooks/useConversations";
import { useDetalheNoEndereco } from "@/hooks/useDetalheNoEndereco";
import type { ContaDeCanal } from "@/hooks/useChannelAccounts";
import {
  rascunhoValido, TEXTO_CAMPO_COM_TEXTO, TEXTO_RASCUNHO_DESCARTADO, type DestinoDoRascunho,
} from "@/lib/assistente/rascunho";
// O `mensagem` é da conversa do link: trocar de conversa tira ele do endereço.
const DA_CONVERSA = ["mensagem"] as const;

/** O rascunho do Seu dia esperando o campo. `id`: a chave da navegação que o trouxe. */
interface RascunhoPendente {
  id: string;
  conversaId: string;
  texto: string;
}

/**
 * As conversas: a lista à esquerda e a conversa aberta à direita (no celular, uma de
 * cada vez). A conversa aberta fica no endereço (`?conversa=`): os links do assistente e
 * das notificações abrem direto, e o "voltar" do celular volta para a lista.
 *
 * `contas` alimenta o filtro por número da lista. O provedor de cada conversa
 * vem dela mesma (`conversation.provider`): com vários provedores ao mesmo
 * tempo, a resposta da equipe sai pela function do provedor em que a conversa
 * entrou, nunca por um provedor "da org".
 */
export function Inbox({ contas = [], modoFoco = false }: { contas?: ContaDeCanal[]; modoFoco?: boolean }) {
  const { aberto, abrir, fechar } = useDetalheNoEndereco("conversa", { limparAoTrocar: DA_CONVERSA });
  // `&mensagem=<id>` (o cursor da assistente marcando a resposta errada): o painel
  // deixa essa mensagem à vista em vez de rolar para o fim.
  const [params] = useSearchParams();
  const mensagemEmFoco = aberto ? params.get("mensagem") : null;

  // O rascunho do Seu dia (src/lib/assistente/rascunho.ts) vem no state da
  // navegação, nunca na URL. Quem envia é a pessoa.
  const location = useLocation();
  const navigate = useNavigate();
  const [rascunho, setRascunho] = useState<RascunhoPendente | null>(null);
  // Usado ou não, o rascunho sai: voltar à conversa não repete.
  const aoUsarRascunho = useCallback((id: string, destino: DestinoDoRascunho) => {
    if (destino === "sem_campo") toast.warning(TEXTO_RASCUNHO_DESCARTADO);
    if (destino === "campo_com_texto") toast.warning(TEXTO_CAMPO_COM_TEXTO);
    setRascunho((x) => (x?.id === id ? null : x));
  }, []);

  // Uma vez por navegação (location.key): também com a pessoa já na conversa.
  const navegacaoLida = useRef<string | null>(null);
  useEffect(() => {
    if (navegacaoLida.current === location.key) return;
    navegacaoLida.current = location.key;
    const state: unknown = location.state;
    // State sem rascunho é de outra tela: fica como está.
    if (!state || typeof state !== "object" || !("rascunho" in state)) return;
    const texto = aberto ? rascunhoValido(state, aberto) : null;
    setRascunho(texto && aberto ? { id: location.key, conversaId: aberto, texto } : null);
    if (!texto) toast.warning(TEXTO_RASCUNHO_DESCARTADO);
    // Sai do histórico, com a URL intacta: recarregar ou voltar não preenche de novo.
    navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: null });
  }, [location, aberto, navigate]);

  // Sem a conversa dele (não existe mais, passou para outra pessoa ou a leitura falhou), o
  // rascunho não tem campo. Ainda lendo, espera.
  const doRascunho = useConversation(rascunho?.conversaId ?? null);
  useEffect(() => {
    if (!rascunho || doRascunho.isFetching || doRascunho.data) return;
    if (doRascunho.data === undefined && !doRascunho.error) return;
    aoUsarRascunho(rascunho.id, "sem_campo");
  }, [rascunho, doRascunho.data, doRascunho.isFetching, doRascunho.error, aoUsarRascunho]);

  // A conversa aberta é lida por ela mesma, e não da lista: a busca, um filtro ou o Modo foco
  // não fecham a conversa em que a pessoa está escrevendo.
  const { data: conversa, isFetching, error, refetch } = useConversation(aberto);

  const convite = (titulo: string, texto: string) => (
    <div className="flex flex-1 items-center justify-center p-6" data-testid="inbox-empty">
      <EstadoVazio
        forma="cartao"
        className="w-full max-w-md"
        icone={<MessageCircle size={20} strokeWidth={1.5} aria-hidden="true" />}
        oQueFalta={titulo}
        porQueImporta={texto}
        acao={null}
      />
    </div>
  );

  const detalhe = !aberto ? null
    : conversa ? (
      // A key separa as conversas: o que se escreve numa não passa para a outra (e não sai
      // para a pessoa errada), e a rolagem e as janelas recomeçam.
      <MessagePanel
        key={conversa.id}
        conversation={conversa}
        mensagemEmFoco={mensagemEmFoco}
        rascunho={rascunho?.conversaId === conversa.id ? rascunho : null}
        aoUsarRascunho={aoUsarRascunho}
      />
    ) : error && !isFetching ? (
      <div className="flex-1 p-6">
        <ErrorState
          title="Não foi possível abrir a conversa"
          error={error}
          action={<Botao variante="contorno" tamanho="compacto" onClick={() => void refetch()}>Tentar de novo</Botao>}
        />
      </div>
    ) : conversa === null && !isFetching ? (
      convite("Conversa não encontrada", "Ela pode ter passado para outra pessoa da equipe. Escolha outra na lista.")
    ) : (
      <div className="flex-1 p-4" aria-busy="true">
        <Esqueleto forma="bloco" altura={320} rotulo="Carregando a conversa" />
      </div>
    );

  return (
    <ListaEDetalhe
      testId="inbox"
      rotuloLista="Conversas"
      rotuloDetalhe="Conversa aberta"
      rotuloVoltar="Voltar para as conversas"
      aoVoltar={fechar}
      lista={<ConversationList contas={contas} selectedId={aberto} onSelect={abrir} modoFoco={modoFoco} />}
      detalhe={detalhe}
      vazio={convite("Selecione uma conversa", "Escolha uma conversa na lista para ver o histórico e responder.")}
    />
  );
}
