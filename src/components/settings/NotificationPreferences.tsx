import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Aviso, Esqueleto, type Classes } from "@/components/via";
import {
  CANAIS_PADRAO,
  useNotificationPreferences,
  useSaveNotificationPreference,
  type ChannelPrefs,
} from "@/hooks/useNotifications";
import { NOTIFICATION_EVENTS } from "@/hooks/useNotificationTemplates";
import estilos from "./notificacoes/Notificacoes.module.css";
import { textoDoErro } from "@/lib/erroNaTela";

const s = estilos as Classes<"cabecalho" | "lista" | "linha" | "evento" | "descricao" | "canais" | "canal" | "nomeDoCanal">;

const EVENTS = NOTIFICATION_EVENTS;

/** `frase` completa o nome que o leitor de tela ouve: "Negócio ganho, por e-mail" (sem travessão, CFG-20). */
const CHANNELS: { key: keyof ChannelPrefs; label: string; frase: string }[] = [
  { key: "channel_in_app", label: "No app", frase: "no app" },
  { key: "channel_email", label: "E-mail", frase: "por e-mail" },
  { key: "channel_whatsapp", label: "WhatsApp", frase: "pelo WhatsApp" },
];

/** O nome do interruptor de um aviso num canal, para o leitor de tela. */
function nomeDoInterruptor(evento: string, canal: keyof ChannelPrefs): string {
  const c = CHANNELS.find((x) => x.key === canal);
  return `${evento}, ${c?.frase ?? canal}`;
}

/**
 * Notificações › O que você recebe: um interruptor por aviso e canal. Fica dentro
 * do cartão da seção (NotificationsTab); grava na hora, sem aviso de sucesso (o
 * interruptor mostra o resultado).
 */
export default function NotificationPreferences() {
  const { data: prefs, isLoading, error } = useNotificationPreferences();
  const save = useSaveNotificationPreference();

  const currentFor = (eventType: string): ChannelPrefs => {
    const row = (prefs ?? []).find((p) => p.event_type === eventType);
    if (!row) return CANAIS_PADRAO;
    return {
      channel_in_app: row.channel_in_app,
      channel_email: row.channel_email,
      channel_whatsapp: row.channel_whatsapp,
    };
  };

  const toggle = async (eventType: string, canal: keyof ChannelPrefs, valor: boolean) => {
    try {
      await save.mutateAsync({ eventType, canal, valor });
    } catch (err) {
      toast.error(textoDoErro(err, "Não foi possível salvar a preferência. Tente de novo."));
    }
  };

  // Com a lista na tela, uma releitura que falha não a tira daqui.
  if (error && !prefs) {
    return (
      <Aviso tom="erro" titulo="Não foi possível carregar as preferências">
        {textoDoErro(error, "Tente de novo em instantes.")}
      </Aviso>
    );
  }

  return (
    <div>
      <div className={s.cabecalho} aria-hidden="true">
        <span>Aviso</span>
        <span className={s.canais}>
          {CHANNELS.map((c) => (
            <span key={c.key} className={s.canal}>{c.label}</span>
          ))}
        </span>
      </div>

      {isLoading ? (
        <div className="grid gap-3 pt-3">
          <Esqueleto forma="bloco" altura={44} rotulo="Carregando as preferências" />
          <Esqueleto forma="bloco" altura={44} />
          <Esqueleto forma="bloco" altura={44} />
        </div>
      ) : (
        <ul className={s.lista} data-testid="notifications-preferences">
          {EVENTS.map((ev) => {
            const cur = currentFor(ev.type);
            return (
              <li key={ev.type} className={s.linha}>
                <div className="min-w-0">
                  <p className={s.evento}>{ev.label}</p>
                  <p className={s.descricao}>{ev.description}</p>
                </div>
                <div className={s.canais}>
                  {CHANNELS.map((c) => (
                    <div key={c.key} className={s.canal}>
                      <Switch
                        checked={cur[c.key]}
                        onCheckedChange={(v) => toggle(ev.type, c.key, v)}
                        aria-label={nomeDoInterruptor(ev.label, c.key)}
                      />
                      <span className={s.nomeDoCanal} aria-hidden="true">{c.label}</span>
                    </div>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
