import { Component, type ErrorInfo, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isStaleChunkError, jaAbriuUmaTela, recarregarUmaVezPorChunkObsoleto } from "@/lib/staleChunk";

interface Props {
  children: ReactNode;
  /** Nome do módulo, usado na mensagem ao usuário. */
  moduleName?: string;
}

interface State {
  error: Error | null;
  /** Reload em andamento por chunk obsoleto: não mostrar o erro nesse instante. */
  recarregando: boolean;
}

/**
 * Captura erros de render das páginas. O usuário sempre vê o que aconteceu e o
 * que fazer — nunca uma tela branca, nunca uma falha silenciosa.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, recarregando: false };

  static getDerivedStateFromError(error: Error): State {
    return { error, recarregando: false };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // O detalhe técnico fica só aqui, no console: a tela diz o que aconteceu e o que fazer.
    console.error("[ErrorBoundary]", error, info.componentStack);

    // Após um publish, a aba antiga pede chunks que não existem mais. Um reload
    // pega a versão nova; se já tentamos nesta sessão, cai no erro normal. Com o
    // CRM já aberto, quem recarrega é a pessoa: o aviso fica no lugar da tela.
    if (isStaleChunkError(error) && !jaAbriuUmaTela()) {
      const recarregando = recarregarUmaVezPorChunkObsoleto(
        typeof window === "undefined" ? undefined : window.sessionStorage,
        () => window.location.reload(),
      );
      if (recarregando) this.setState({ recarregando: true });
    }
  }

  private reset = () => this.setState({ error: null, recarregando: false });

  render() {
    const { error, recarregando } = this.state;
    if (!error) return this.props.children;
    // Reload disparado: tela neutra até a nova versão carregar.
    if (recarregando) return <div className="min-h-[50vh]" aria-hidden />;

    const where = this.props.moduleName ? ` em ${this.props.moduleName}` : "";
    // O React guarda a falha do download: tentar de novo sem recarregar daria o mesmo erro.
    const naoBaixou = isStaleChunkError(error);

    return (
      <div className="flex min-h-[50vh] items-center justify-center p-6">
        <div className="via-card max-w-md space-y-4 p-6 text-center">
          <h2
            className="font-display text-xl font-medium"
            style={{ color: "var(--via-text-primary)" }}
          >
            {naoBaixou ? "Esta tela não abriu" : `Algo deu errado${where}`}
          </h2>
          <p className="text-sm" style={{ color: "var(--via-text-body)" }}>
            {naoBaixou
              ? "Pode ter saído uma versão nova do CRM, ou a conexão caiu. Recarregue a página para continuar."
              : "Não foi possível carregar esta tela. Tente novamente; se o erro persistir, recarregue a página ou avise um administrador."}
          </p>
          <Button onClick={naoBaixou ? () => window.location.reload() : this.reset} className="gap-2">
            <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
            {naoBaixou ? "Recarregar a página" : "Tentar novamente"}
          </Button>
        </div>
      </div>
    );
  }
}
