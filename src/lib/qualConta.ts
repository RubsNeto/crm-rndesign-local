// O número que o servidor vai usar quando ninguém escolhe um, para a tela mostrar os modelos dele.
import {
  contaDosAvisos as dosAvisos, contaQueComeca as queComeca,
} from "../../supabase/functions/_shared/qualConta.ts";
import type { ContaDeCanal } from "@/hooks/useChannelAccounts";

const doWhatsapp = (contas: readonly ContaDeCanal[]) => contas.filter((c) => c.is_active && c.channel === "whatsapp");

/** O da abordagem ativa e das automações. */
export const contaQueComeca = (contas: readonly ContaDeCanal[]): ContaDeCanal | null => queComeca(doWhatsapp(contas));
/** O dos avisos à equipe e dos lembretes ao contato. */
export const contaDosAvisos = (contas: readonly ContaDeCanal[]): ContaDeCanal | null => dosAvisos(doWhatsapp(contas));
