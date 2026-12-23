import { previaLocal } from "@/lib/instalacao";
import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageSkeleton } from "@/components/PageSkeleton";
import { ErrorState } from "@/components/ErrorState";
import { CabecalhoDaTela, EstadoVazio, Pagina } from "@/components/via";
import { ProviderWizard } from "@/components/whatsapp/ProviderWizard";
import { FaixaDaConexao } from "@/components/whatsapp/FaixaDaConexao";
import { Inbox } from "@/components/whatsapp/Inbox";
import { ModoFocoToggle } from "@/components/whatsapp/ModoFocoToggle";
import { useAuth } from "@/hooks/useAuth";
import { useContagemDeConversas, type ContagemDeConversas } from "@/hooks/useListaDeConversas";
import { useModoFoco } from "@/hooks/useModoFoco";
import { useWhatsAppSetup } from "@/hooks/useWhatsAppConfig";
import { textoDoErro } from "@/lib/erroNaTela";

function contagem(n: number, um: string, varios: string) {
  return `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
}

/**
 * O resumo do cabeçalho: as conversas abertas (não encerradas). No Modo foco, as suas
 * (o mesmo recorte da lista). Sem os dados ainda, nada.
 */
function resumoDasConversas(contagemDelas: ContagemDeConversas | undefined, modoFoco: boolean): string | undefined {
  if (!contagemDelas) return undefined;
  const { abertas, minhas } = contagemDelas;
  if (modoFoco) return minhas === 0 ? "Nenhuma conversa sua" : contagem(minhas, "conversa sua", "conversas suas");
  return abertas === 0 ? "Nenhuma conversa aberta" : contagem(abertas, "conversa aberta", "conversas abertas");
}

export default function WhatsAppPage() {
  const { data: setup, isLoading, error, refetch } = useWhatsAppSetup();
  const [modoFoco, setModoFoco] = useModoFoco();
  const { isAdmin } = useAuth();
  const { data: contagemDelas } = useContagemDeConversas();
  // Aberto o assistente, ele fica até a pessoa terminar ou sair: verificar a conta da
  // Meta já cria a conta de canal (e `configured` vira verdadeiro), e antes disso o
  // assistente sumia no meio, antes do passo do webhook.
  const [assistenteAberto, setAssistenteAberto] = useState(false);
  const mostrarDemo = previaLocal && isAdmin && !setup?.configured;
  if (setup && !setup.configured && isAdmin && !mostrarDemo && !assistenteAberto) setAssistenteAberto(true);

  if (isLoading) {
    return (
      <AppShell>
        <PageSkeleton />
      </AppShell>
    );
  }

  if (error) {
    return (
      <AppShell>
        <Pagina>
          <CabecalhoDaTela titulo="Conversas" />
          <ErrorState
            title="Não foi possível carregar a configuração do WhatsApp"
            message={`${textoDoErro(error, "")} Recarregue a página.`.trim()}
          />
        </Pagina>
      </AppShell>
    );
  }

  // Só o administrador conecta: o banco recusa os outros, e o assistente seria um beco sem saída.
  if (!setup?.configured && !isAdmin) {
    return (
      <AppShell>
        <Pagina>
          <CabecalhoDaTela titulo="Conversas" />
          <EstadoVazio
            icone={<MessageCircle size={20} strokeWidth={1.5} />}
            forma="lista"
            oQueFalta="O WhatsApp ainda não está conectado"
            porQueImporta="Quando o administrador conectar um número, as conversas aparecem aqui."
            acao={null}
          />
        </Pagina>
      </AppShell>
    );
  }

  // Sem nenhuma conta de canal ativa: o assistente de conexão, que tem o próprio título.
  // Com conta, as conversas. Cada conversa sabe por qual número e provedor entrou, então
  // a lista não precisa de um provedor "da org".
  if (!setup || (!setup.configured && !mostrarDemo) || assistenteAberto) {
    return (
      <AppShell>
        <div className="py-6">
          <ProviderWizard
            onDone={async () => {
              // Fecha só com o estado novo lido: com o cache antigo ("sem canal"),
              // o assistente se reabria no render seguinte.
              await refetch();
              setAssistenteAberto(false);
            }}
          />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      {/* Ampla: a conversa aberta aproveita a largura toda da tela. */}
      <Pagina largura="ampla">
        <CabecalhoDaTela
          titulo="Conversas"
          resumo={resumoDasConversas(contagemDelas, modoFoco)}
          acoes={<ModoFocoToggle ativo={modoFoco} onChange={setModoFoco} />}
        />
        {mostrarDemo ? <p className="text-sm">Demonstração local. As mensagens são simuladas.</p> : <FaixaDaConexao />}
        {/* A ListaEDetalhe entra sozinha, sem `data-entrada`: um transform no caminho
            prenderia a conversa aberta do celular nesta caixa. */}
        <Inbox contas={setup.contas} modoFoco={modoFoco} />
      </Pagina>
    </AppShell>
  );
}
