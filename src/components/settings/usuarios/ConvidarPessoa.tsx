import { useState, type FormEvent } from "react";
import { Copy, Mail, MessageCircle } from "lucide-react";
import { AncoraBotao, Botao, BotaoIcone, Campo, CampoDeEscolha, CampoSenha } from "@/components/via";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { classesCampo } from "@/components/via/Campo";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { copiarTexto } from "@/components/settings/api/copiar";
import { conferirSenha, emailValido, senhaLongaDemais } from "@/components/auth/validacao";
import { useOrganization } from "@/hooks/useSetup";
import { useRegrasDaEquipe } from "@/hooks/useRegrasDaEquipe";
import { AvisoDaPrevia } from "@/components/AvisoDaPrevia";
import type { useTeamManagement, TeamMember } from "@/hooks/useTeamManagement";
import { chamarEquipe } from "@/hooks/useTeamManagement";
import { linkDoConvite, textoDoConvite } from "./convites";
import { oQueVe, PAPEIS, type PapelDaEquipe } from "./papeis";

const SEM_GERENTE = "nenhum";

/**
 * Convidar uma pessoa: primeiro quem ela é (e-mail, papel e, para vendedor, o gerente),
 * depois o link para mandar. Quem entra por ele já entra aprovado, com o papel no lugar.
 */
export function ConvidarPessoa({
  aberto,
  aoFechar,
  gerentes,
  convidar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  gerentes: Pick<TeamMember, "id" | "full_name">[];
  convidar: ReturnType<typeof useTeamManagement>["convidar"];
}) {
  return (
    <Dialog open={aberto} onOpenChange={(abrir) => !abrir && aoFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto" data-testid="convite">
        {/* O conteúdo nasce a cada abertura: o convite anterior não reaparece. */}
        <Conteudo aoFechar={aoFechar} gerentes={gerentes} convidar={convidar} />
      </DialogContent>
    </Dialog>
  );
}

function Conteudo({ aoFechar, gerentes, convidar }: Omit<Parameters<typeof ConvidarPessoa>[0], "aberto">) {
  const direta = import.meta.env.VITE_FLOWCRM_SELF_HOSTED === "true";
  const qc = useQueryClient();
  const regras = useRegrasDaEquipe();
  const { data: empresa } = useOrganization();
  const [email, setEmail] = useState("");
  const [nome, setNome] = useState("");
  const [senha, setSenha] = useState("");
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState<string | undefined>();
  const [papel, setPapel] = useState<PapelDaEquipe>("vendedor");
  const [gerente, setGerente] = useState(SEM_GERENTE);
  const [feito, setFeito] = useState<{ id: string; email: string } | null>(null);

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault();
    const limpo = email.trim().toLowerCase();
    if (!emailValido(limpo)) {
      setErro("Escreva o e-mail da pessoa, como nome@empresa.com.br.");
      return;
    }
    const gerenteId = papel === "vendedor" && gerente !== SEM_GERENTE ? gerente : null;
    if (direta) {
      if (nome.trim().length < 3 || !conferirSenha(senha).ok || senhaLongaDemais(senha)) {
        toast.error("Informe o nome e uma senha inicial com pelo menos 6 caracteres.");
        return;
      }
      setCriando(true);
      try {
        await chamarEquipe({ acao: "convidar", email: limpo, papel, gerente_id: gerenteId, nome: nome.trim(), senha_inicial: senha }, "Não foi possível criar o usuário.");
        setSenha("");
        await Promise.all([qc.invalidateQueries({ queryKey: ["team-members"] }), qc.invalidateQueries({ queryKey: ["org-members"] }), qc.invalidateQueries({ queryKey: ["convites"] })]);
        toast.success("Usuário criado");
        aoFechar();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Não foi possível criar o usuário.");
      } finally {
        setCriando(false);
      }
      return;
    }
    convidar.mutate(
      { email: limpo, papel, gerenteId },
      { onSuccess: (r) => r.convite && setFeito({ id: r.convite, email: limpo }) },
    );
  };

  if (feito) {
    const link = linkDoConvite(feito.id);
    const texto = textoDoConvite({ empresa: empresa?.name, email: feito.email, link });
    return (
      <>
        <DialogHeader>
          <DialogTitle>Agora mande o link</DialogTitle>
          <DialogDescription>
            Só {feito.email} consegue usar, nos próximos 7 dias. A pessoa entra na hora, sem esperar aprovação.
          </DialogDescription>
        </DialogHeader>
        <AvisoDaPrevia>Publique o app e convide pelo endereço publicado.</AvisoDaPrevia>
        <div className="flex items-end gap-2">
          <Campo id="convite-link" rotulo="Link do convite" readOnly value={link} className="min-w-0 flex-1" />
          <BotaoIcone
            rotulo="Copiar o link"
            icone={<Copy size={20} strokeWidth={1.5} />}
            onClick={() => void copiarTexto(link, "Link copiado")}
            data-testid="convite-copiar"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <AncoraBotao
            externo
            variante="contorno"
            href={`https://wa.me/?text=${encodeURIComponent(texto)}`}
            icone={<MessageCircle size={18} strokeWidth={1.5} />}
          >
            Mandar pelo WhatsApp
          </AncoraBotao>
          <AncoraBotao
            variante="contorno"
            href={`mailto:${feito.email}?subject=${encodeURIComponent("Seu convite para o Flow CRM")}&body=${encodeURIComponent(texto)}`}
            icone={<Mail size={18} strokeWidth={1.5} />}
          >
            Mandar por e-mail
          </AncoraBotao>
        </div>
        <DialogFooter>
          <Botao
            variante="contorno"
            onClick={() => {
              setFeito(null);
              setEmail("");
            }}
          >
            Convidar outra pessoa
          </Botao>
          <Botao onClick={aoFechar}>Pronto</Botao>
        </DialogFooter>
      </>
    );
  }

  return (
    <form className="grid gap-4" onSubmit={enviar} noValidate>
      <DialogHeader>
        <DialogTitle>{direta ? "Criar usuário" : "Convidar uma pessoa"}</DialogTitle>
        <DialogDescription>{direta ? "Defina os dados e a senha inicial da pessoa." : "Ela recebe um link e entra já com o papel que você escolher aqui."}</DialogDescription>
      </DialogHeader>
      <Campo
        id="convite-email"
        rotulo="E-mail da pessoa"
        type="email"
        inputMode="email"
        autoComplete="off"
        placeholder="nome@empresa.com.br"
        value={email}
        erro={erro}
        onChange={(e) => {
          setEmail(e.target.value);
          setErro(undefined);
        }}
      />
      {direta && <>
        <Campo id="convite-nome" rotulo="Nome da pessoa" value={nome} onChange={(e) => setNome(e.target.value)} />
        <CampoSenha id="convite-senha" rotulo="Senha inicial" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} dica="Escolha uma senha com pelo menos 6 caracteres." />
      </>}
      <CampoDeEscolha id="convite-papel" rotulo="Papel" dica={oQueVe(papel, regras)}>
        <Select value={papel} onValueChange={(v) => setPapel(v as PapelDaEquipe)}>
          <SelectTrigger id="convite-papel" className={classesCampo.gatilho} aria-describedby="convite-papel-dica">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAPEIS.filter((p) => p.valor !== "admin").map((p) => (
              <SelectItem key={p.valor} value={p.valor}>{p.rotulo}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CampoDeEscolha>
      {papel === "vendedor" && gerentes.length > 0 ? (
        <CampoDeEscolha id="convite-gerente" rotulo="Gerente">
          <Select value={gerente} onValueChange={setGerente}>
            <SelectTrigger id="convite-gerente" className={classesCampo.gatilho}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SEM_GERENTE}>Sem gerente</SelectItem>
              {gerentes.map((g) => (
                <SelectItem key={g.id} value={g.id}>{g.full_name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CampoDeEscolha>
      ) : null}
      <DialogFooter>
        <Botao variante="contorno" onClick={aoFechar}>Cancelar</Botao>
        <Botao type="submit" carregando={direta ? criando : convidar.isPending} data-testid="convite-criar">{direta ? "Criar usuário" : "Criar convite"}</Botao>
      </DialogFooter>
    </form>
  );
}
