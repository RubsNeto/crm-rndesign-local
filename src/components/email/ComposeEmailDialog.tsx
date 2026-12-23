import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { AreaTexto, Botao, Campo, CampoDeEscolha } from "@/components/via";
import { classesCampo } from "@/components/via/Campo";
import type { EmailComecado } from "@/components/email/caixaDeEmail";
import { useEmailConnection } from "@/hooks/useEmailConnection";
import { useEmailSettings } from "@/hooks/useEmailSettings";
import { useSendEmail } from "@/hooks/useEmails";
import { useEmailTemplates } from "@/hooks/useEmailTemplates";
import { useOrgApiKey } from "@/hooks/useOrgApiKey";
import { textoDoErro } from "@/lib/erroNaTela";
import { escolherProvedor } from "@/lib/remetente";

const SEM_MODELO = "__none__";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** O que já vem preenchido, como numa resposta. Outro objeto recomeça a janela aberta. */
  preset?: EmailComecado;
  /**
   * Quem abriu mostra o resultado: recebe a conversa do e-mail enviado (ou null, quando o
   * envio não devolve uma). Com ele, a janela não dá aviso de sucesso; sem ele, avisa.
   */
  aoEnviar?: (conversa: string | null) => void;
}

/** Quem o cliente vai ver como remetente. Vazio enquanto não dá para saber. */
function useRemetente(respondendoNoGmail: boolean): string {
  const { data: config } = useEmailSettings();
  const { data: temChave } = useOrgApiKey("resend");
  const { data: gmail } = useEmailConnection();
  if (config === undefined || temChave === undefined || gmail === undefined) return "";
  const provedor = escolherProvedor(config, temChave, !!gmail, respondendoNoGmail);
  if (provedor === "resend") return `Enviado pelo e-mail da empresa, ${config?.from_email || "o cadastrado no Resend"}.`;
  return provedor === "gmail" ? `Enviado pela sua conta do Gmail, ${gmail?.email}.` : "";
}

export function ComposeEmailDialog({ open, onOpenChange, preset, aoEnviar }: Props) {
  const sendEmail = useSendEmail();
  const { data: templates } = useEmailTemplates();
  const remetente = useRemetente(!!preset?.threadId);

  const [form, setForm] = useState({ to: "", subject: "", body: "" });
  const [modelo, setModelo] = useState(SEM_MODELO);

  useEffect(() => {
    if (open) {
      setForm({ to: preset?.to ?? "", subject: preset?.subject ?? "", body: "" });
      setModelo(SEM_MODELO);
    }
  }, [open, preset]);

  const aplicarModelo = (id: string) => {
    setModelo(id);
    if (id === SEM_MODELO) return;
    const template = templates?.find((t) => t.id === id);
    if (!template) return;
    // Na resposta o assunto fica: com outro, ela sairia da conversa.
    setForm((f) => ({ ...f, subject: preset?.resposta ? f.subject : template.subject, body: template.body_html }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.to.trim() || !form.subject.trim()) {
      toast.error("Informe o destinatário e o assunto.");
      return;
    }
    try {
      const enviado = (await sendEmail.mutateAsync({
        to: form.to.trim(),
        subject: form.subject.trim(),
        body_html: form.body,
        // Trocou o destinatário: o servidor acha o contato pelo endereço novo.
        contact_id: form.to.trim() === preset?.to ? preset?.contactId ?? null : null,
        thread_id: preset?.threadId ?? null,
      })) as { thread_id?: string | null } | null | undefined;
      onOpenChange(false);
      if (aoEnviar) aoEnviar(enviado?.thread_id ?? preset?.threadId ?? null);
      else toast.success("E-mail enviado.");
    } catch (error) {
      toast.error(textoDoErro(error, "Não foi possível enviar o e-mail. Tente de novo."));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* No celular a janela rola por dentro: o Enviar fica alcançável. */}
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto" data-testid="compose-dialog">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{preset?.resposta ? "Responder" : "Novo e-mail"}</DialogTitle>
            <DialogDescription>{remetente || "O e-mail enviado fica guardado aqui."}</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              id="to"
              rotulo="Para"
              type="email"
              autoComplete="email"
              value={form.to}
              onChange={(e) => setForm({ ...form, to: e.target.value })}
              placeholder="cliente@empresa.com"
            />
            <CampoDeEscolha id="template" rotulo="Modelo">
              <Select value={modelo} onValueChange={aplicarModelo}>
                <SelectTrigger id="template" aria-label="Modelo" className={classesCampo.gatilho}>
                  <SelectValue placeholder="Sem modelo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_MODELO}>Sem modelo</SelectItem>
                  {(templates ?? []).map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CampoDeEscolha>
          </div>
          <Campo
            id="subject"
            rotulo="Assunto"
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
          />
          <AreaTexto
            id="body"
            rotulo="Mensagem"
            linhas={8}
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            placeholder="Escreva sua mensagem"
            autoFocus={!!preset?.resposta}
          />

          <DialogFooter className="gap-2 sm:space-x-0">
            <Botao type="button" variante="contorno" onClick={() => onOpenChange(false)}>
              Cancelar
            </Botao>
            <Botao type="submit" carregando={sendEmail.isPending} data-testid="compose-enviar">
              Enviar
            </Botao>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
