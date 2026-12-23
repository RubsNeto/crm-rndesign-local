import { useNavigate } from "react-router-dom";
import { Aviso, Botao } from "@/components/via";
import { listaEmTexto } from "@/components/deals/negocio/resumo";
import { useAuth } from "@/hooks/useAuth";
import { rotuloDaConta, useChannelAccounts } from "@/hooks/useChannelAccounts";
import { caminhoDoGuia, ehQueda, pendenciaDaConta, ROTA_DOS_CANAIS, textosDaPendencia } from "@/lib/channelStatus";

/** O servidor confere as conexões a cada 5 minutos: reler antes disso não traz nada novo. */
const RELER_A_CADA_MS = 5 * 60_000;

/**
 * Acima das conversas, quando um número para de funcionar. Sem ela, quem atende só descobre
 * pelo cliente que reclama: a lista continua ali, e nada novo chega.
 */
export function FaixaDaConexao() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const { data: contas } = useChannelAccounts({ relerACada: RELER_A_CADA_MS });
  const caidas = (contas ?? []).flatMap((conta) => {
    const pendencia = pendenciaDaConta(conta);
    return ehQueda(pendencia) ? [{ nome: rotuloDaConta(conta), pendencia: pendencia! }] : [];
  });
  if (caidas.length === 0) return null;

  const uma = caidas.length === 1 ? caidas[0].pendencia : null;
  return (
    <div data-testid="conversas-sem-conexao">
      <Aviso
        tom="erro"
        compacto
        titulo={
          <span data-via-mask>
            {listaEmTexto(caidas.map((c) => c.nome))} {uma ? "está" : "estão"} sem conexão
          </span>
        }
        acao={isAdmin ? (
          <Botao
            variante="contorno"
            tamanho="compacto"
            onClick={() => navigate(uma ? caminhoDoGuia(uma) : ROTA_DOS_CANAIS)}
          >
            {uma ? "Reconectar" : "Ver os canais"}
          </Botao>
        ) : null}
      >
        {isAdmin && uma
          ? textosDaPendencia(uma).detalhe
          : `As mensagens não chegam nem saem.${isAdmin ? "" : " Avise um administrador."}`}
      </Aviso>
    </div>
  );
}
