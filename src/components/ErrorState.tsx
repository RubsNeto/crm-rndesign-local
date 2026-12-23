import type { ReactNode } from "react";
import { textoDoErro } from "@/lib/erroNaTela";

/** A frase que o nosso código escreve passa; a crua (banco, API) fica no console. */
function messageOf(error: unknown): string {
  return textoDoErro(error, "Recarregue a página e tente de novo.");
}

/**
 * Estado de erro padrão do CRM: card com título em coral + mensagem derivada
 * do erro. Extraído do padrão repetido nas páginas de lista para manter
 * consistência. Aceita `error` (Error | string | unknown) ou `message` direto.
 */
export function ErrorState({
  title = "Não foi possível carregar",
  error,
  message,
  action,
}: {
  title?: string;
  error?: unknown;
  message?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="via-card p-4" data-testid="error-state">
      <p className="text-sm font-medium text-via-coral">{title}</p>
      <p className="text-sm" style={{ color: "var(--via-text-body)" }}>
        {message ?? messageOf(error)}
      </p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
