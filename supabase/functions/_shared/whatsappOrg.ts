// WhatsApp da empresa para um número qualquer (alguém da equipe ou um contato), fora
// de uma conversa: a Evolution manda texto livre; a Meta e o Zernio exigem um modelo
// aprovado, e o texto vai como variável dele.
// Usado por notification-dispatcher (avisos à equipe) e appointment-dispatcher
// (lembrete e falta, ao contato).
//
// A conta que envia é a marcada como padrão de notificações em channel_accounts
// (ver _shared/canal.ts); sem marcação, a primeira que pode iniciar conversa.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { contaDeNotificacoes } from "./canal.ts";
import { acharConversa } from "./conversa.ts";
import { cortar } from "./cortar.ts";
import { enviarPelaConta, type ResultadoEnvio } from "./envio.ts";
import { gravarEnviada, registrarEnvio } from "./envioDoCrm.ts";
import { canalOficialDaConta, enviarTemplate } from "./templateWhatsapp.ts";

const naoSaiu = (motivo: string): ResultadoEnvio => ({ ok: false, providerMessageId: null, motivo });

/**
 * `naConversa`: se a pessoa já conversa com este número, a mensagem aparece lá. A equipe e
 * a IA entendem do que ela está falando quando responde "confirmo" a um lembrete.
 */
export async function enviarWhatsappOrg(
  admin: SupabaseClient, orgId: string, numero: string, texto: string, templateNome: string | null,
  { naConversa = false } = {},
): Promise<ResultadoEnvio> {
  const conta = await contaDeNotificacoes(admin, orgId);
  if (!conta) return naoSaiu("Nenhum canal de WhatsApp está conectado.");

  let envio: ResultadoEnvio;
  if (conta.provider === "evolution") {
    envio = await enviarPelaConta(conta, { phone_number: numero }, texto);
  } else if (templateNome) {
    // A Meta recusa quebra de linha e espaço repetido dentro de uma variável.
    const variavel = cortar(texto.replace(/\s+/g, " ").trim(), 1000);
    envio = await enviarTemplate(canalOficialDaConta(conta), numero, { nome: templateNome, idioma: "pt_BR" }, [variavel]);
  } else {
    return naoSaiu("Pela API oficial, o aviso por WhatsApp precisa de um modelo aprovado. Escolha um em Configurações > Notificações.");
  }

  if (!envio.ok) return envio;

  const conversa = naConversa && await acharConversa(admin, {
    org_id: orgId, phone_number: numero, channel: "whatsapp", channel_account_id: conta.id, provider: conta.provider,
  });
  if (conversa) {
    const { error } = await gravarEnviada(admin, {
      conversation_id: conversa.id, org_id: orgId, provider_message_id: envio.providerMessageId, content: texto, origem: "lembrete",
    });
    if (error) console.error(`[whatsapp] lembrete fora da conversa ${conversa.id}: ${error.message}`);
  } else {
    // Sem o registro, o aviso do provedor faria este envio passar por algo que a equipe
    // escreveu no celular.
    await registrarEnvio(admin, orgId, envio.providerMessageId);
  }
  return envio;
}
