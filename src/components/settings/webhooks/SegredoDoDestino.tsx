import { useId, useState } from "react";
import { toast } from "sonner";
import { Copy, RefreshCw } from "lucide-react";
import { Botao, BotaoIcone } from "@/components/via";
import { Confirmar } from "@/components/settings/Confirmar";
import { useRegenerateWebhookSecret, type WebhookEndpoint } from "@/hooks/useWebhooks";
import { textoDoErro } from "@/lib/erroNaTela";
import { copiar, s } from "./pecas";
import { CONFIRMAR_SEGREDO } from "./textos";

/**
 * O segredo do destino: ver, copiar e trocar (com a pergunta antes, INT-18). `soCopiar`: numa linha, para
 * quem já leu ao lado para que ele serve; a troca fica em Webhooks.
 */
export function SegredoDoDestino({ destino, soCopiar = false }: { destino: WebhookEndpoint; soCopiar?: boolean }) {
  const [ver, setVer] = useState(false);
  const [trocando, setTrocando] = useState(false);
  const regenerar = useRegenerateWebhookSecret();
  // O mesmo destino pode estar aberto em dois cartões da página.
  const rotulo = useId();

  // O segredo novo aparece na hora: sem aviso de sucesso. Na falha, avisa e relança,
  // para a confirmação ficar aberta.
  const trocar = async () => {
    try {
      await regenerar.mutateAsync(destino.id);
    } catch (e) {
      toast.error(textoDoErro(e, "Não foi possível trocar o segredo. Tente de novo."));
      throw e;
    }
  };

  return (
    <div className={s.pilha}>
      <div className={s.segredo}>
        <span className={soCopiar ? "sr-only" : s.rotulo} id={rotulo}>
          {destino.format === "painel_preditivo" ? "Segredo (cabeçalho x-webhook-secret)" : "Segredo da assinatura"}
        </span>
        <code className={s.valorSegredo} aria-labelledby={rotulo} data-testid="webhook-segredo">
          {ver ? destino.secret : `${destino.secret.slice(0, 6)}••••••`}
        </code>
        <Botao variante="discreto" tamanho="compacto" onClick={() => setVer((v) => !v)}>
          {ver ? "Ocultar" : "Mostrar"}
        </Botao>
        <BotaoIcone
          rotulo="Copiar o segredo"
          variante="discreto"
          tamanho="compacto"
          icone={<Copy size={18} strokeWidth={1.5} />}
          onClick={() => copiar(destino.secret, "Segredo copiado.")}
        />
        {soCopiar ? null : (
          <Botao
            variante="contorno"
            tamanho="compacto"
            icone={<RefreshCw size={18} strokeWidth={1.5} />}
            onClick={() => setTrocando(true)}
            data-testid="webhook-trocar-segredo"
          >
            Trocar
          </Botao>
        )}
      </div>
      <Confirmar
        aberto={trocando}
        titulo={CONFIRMAR_SEGREDO.titulo}
        descricao={CONFIRMAR_SEGREDO.descricao}
        acao={CONFIRMAR_SEGREDO.acao}
        aoConfirmar={trocar}
        aoFechar={() => setTrocando(false)}
        testId="webhook-trocar-segredo-confirmar"
      />
    </div>
  );
}
