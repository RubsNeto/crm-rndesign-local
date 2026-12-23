import { useMemo, useState } from "react";
import { ArrowRightLeft, UserCheck, UserCog, UserMinus, UserPlus, UserX, Shuffle } from "lucide-react";
import { useConvites, useTeamManagement, type Convite, type TeamMember } from "@/hooks/useTeamManagement";
import { useRegrasDaEquipe } from "@/hooks/useRegrasDaEquipe";
import {
  Avatar, Botao, CartaoTopo, CONSULTA_DO_CELULAR, Estado, EstadoVazio, Segmentado, Tabela, useMidia,
  type ColunaDaTabela, type TomEstado,
} from "@/components/via";
import { MenuDaLinha } from "@/components/listas/MenuDaLinha";
import { FILTRO } from "@/components/listas/filtros";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { AssignedChannelsCell } from "@/components/settings/AssignedChannelsCell";
import { Confirmar } from "@/components/settings/Confirmar";
import { ErroDeLeitura } from "@/components/settings/integracoes/ErroDeLeitura";
import { ConvidarPessoa } from "@/components/settings/usuarios/ConvidarPessoa";
import { ConvitesAbertos } from "@/components/settings/usuarios/ConvitesAbertos";
import { prazoDoConvite } from "@/components/settings/usuarios/convites";
import { PassarCarteira, type PedidoDeCarteira } from "@/components/settings/usuarios/PassarCarteira";
import { PAPEIS, papelDe, rotuloDoPapel, type PapelDaEquipe } from "@/components/settings/usuarios/papeis";

type Situacao = "pending" | "active" | "inactive" | "rejected";
/** O recusado aparece junto dos inativos: os dois estão fora. */
type FiltroDeSituacao = "all" | "pending" | "active" | "inactive";
type FiltroDePapel = "all" | PapelDaEquipe;

const ICONE_MENU = "mr-2 h-4 w-4";
const SEM_GERENTE = "nenhum";

function situacaoDe(m: TeamMember): Situacao {
  if (m.is_approved) return m.is_active ? "active" : "inactive";
  return m.is_active ? "pending" : "rejected";
}

const ESTADO_DA_SITUACAO: Record<Situacao, { tom: TomEstado; rotulo: string }> = {
  pending: { tom: "atencao", rotulo: "Pendente" },
  active: { tom: "sucesso", rotulo: "Ativo" },
  inactive: { tom: "neutro", rotulo: "Inativo" },
  rejected: { tom: "neutro", rotulo: "Recusado" },
};

const noFiltro = (s: Situacao): FiltroDeSituacao => (s === "rejected" ? "inactive" : s);
const nomeDe = (m: TeamMember) => m.full_name?.trim() || m.email || "Sem nome";

/**
 * Configurações › Usuários › Equipe: quem está na plataforma, o papel, o gerente, os canais
 * que cada pessoa atende e a situação. As ações da linha ficam no "..."; rejeitar e desativar
 * pedem confirmação antes, porque a pessoa perde o acesso na hora. A lista é de pessoas: a
 * telemetria não lê o rótulo dos cliques nela (`data-via-mask`).
 */
export default function TeamSettings() {
  const {
    members, isLoading, isError, isFetching, refetch, approveMember, rejectMember, changeRole, setManager, setRodizio, deactivateMember,
    reactivateMember, passarClientes, setAssignedChannels, convidar, cancelarConvite,
  } = useTeamManagement();
  const { distribuicao } = useRegrasDaEquipe();
  const { data: convites } = useConvites();
  const [roleFilter, setRoleFilter] = useState<FiltroDePapel>("all");
  const [statusFilter, setStatusFilter] = useState<FiltroDeSituacao>("all");
  const [convidando, setConvidando] = useState(false);
  const [rejeitando, setRejeitando] = useState<TeamMember | null>(null);
  const [conferindo, setConferindo] = useState<{ membro: TeamMember; convite: Convite } | null>(null);
  const [cancelando, setCancelando] = useState<Convite | null>(null);
  const [carteira, setCarteira] = useState<PedidoDeCarteira | null>(null);
  const noCelular = useMidia(CONSULTA_DO_CELULAR);

  const ativos = useMemo(() => members.filter((m) => situacaoDe(m) === "active"), [members]);
  const gerentes = useMemo(() => ativos.filter((m) => papelDe(m) === "gerente"), [ativos]);
  const doPapel = useMemo(
    () => members.filter((m) => roleFilter === "all" || papelDe(m) === roleFilter),
    [members, roleFilter],
  );
  const filtered = useMemo(
    () => doPapel.filter((m) => statusFilter === "all" || noFiltro(situacaoDe(m)) === statusFilter),
    [doPapel, statusFilter],
  );
  const total = (s: FiltroDeSituacao) => doPapel.filter((m) => noFiltro(situacaoDe(m)) === s).length;
  const filtrando = roleFilter !== "all" || statusFilter !== "all";

  /**
   * Quem foi convidado e aparece pendente criou a conta sem o link do convite. Pode ter só esquecido dele, ou ser
   * outra pessoa que sabia o e-mail. Aprovada, a conta recebe o papel do convite: por isso a pergunta antes.
   */
  const aprovar = (m: TeamMember) => {
    const convite = convites?.find((c) => c.email === m.email?.trim().toLowerCase() && !prazoDoConvite(c.expira_em).vencido);
    if (convite) setConferindo({ membro: m, convite });
    else approveMember.mutate(m.id);
  };

  /** O administrador só recebe clientes do rodízio se quiser. */
  const noRodizio = (m: TeamMember) => distribuicao === "rodizio" && papelDe(m) === "admin" && m.crm_role === "agente";

  // Quem pediu acesso espera uma resposta, e o "..." só aparece com o mouse na linha: aprovar fica à vista.
  const estadoNaCelula = (m: TeamMember) => {
    const { tom, rotulo } = ESTADO_DA_SITUACAO[situacaoDe(m)];
    return (
      <span className="flex items-center gap-3">
        <Estado tom={tom} rotulo={rotulo} />
        {situacaoDe(m) === "pending" ? (
          <Botao
            variante="suave"
            tamanho="compacto"
            disabled={approveMember.isPending}
            onClick={() => aprovar(m)}
            aria-label={`Aprovar ${nomeDe(m)}`}
          >
            Aprovar
          </Botao>
        ) : null}
      </span>
    );
  };

  // Só quem está ativo atende: os canais aparecem para ele. No celular, só o ícone: o
  // botão com o texto cortava o nome e a situação.
  const canais = (m: TeamMember) =>
    situacaoDe(m) === "active" ? (
      <AssignedChannelsCell
        channels={m.assigned_channels ?? []}
        onSave={(channels) => setAssignedChannels.mutate({ userId: m.id, channels })}
        nome={nomeDe(m)}
        soIcone={noCelular}
      />
    ) : null;

  const seletorDeGerente = (m: TeamMember) => {
    if (situacaoDe(m) !== "active" || papelDe(m) !== "vendedor") return null;
    // O gerente que saiu ou mudou de papel não está na lista: vale como sem gerente.
    const atual = gerentes.some((g) => g.id === m.manager_id) ? m.manager_id! : SEM_GERENTE;
    return (
      <Select value={atual} onValueChange={(v) => setManager.mutate({ userId: m.id, gerenteId: v === SEM_GERENTE ? null : v })}>
        <SelectTrigger className="w-[170px]" aria-label={`Gerente de ${nomeDe(m)}`}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={SEM_GERENTE}>Sem gerente</SelectItem>
          {gerentes.map((g) => <SelectItem key={g.id} value={g.id}>{nomeDe(g)}</SelectItem>)}
        </SelectContent>
      </Select>
    );
  };

  const colunas: ColunaDaTabela<TeamMember>[] = [
    {
      id: "nome",
      titulo: "Nome",
      principal: true,
      // O e-mail sob o nome, em qualquer largura (uma coluna própria sumia abaixo de 1280).
      celula: (m) => (
        <span className="flex min-w-0 items-center gap-2">
          <Avatar nome={nomeDe(m)} src={m.avatar_url} tamanho="p" />
          <span className="grid min-w-0">
            <span className="truncate">{nomeDe(m)}</span>
            {m.email && m.email !== nomeDe(m) ? (
              <span className="truncate text-[length:var(--via-fs-apoio)] font-normal text-[color:var(--via-tinta-2)]" data-testid="usuario-email">
                {m.email}
              </span>
            ) : null}
          </span>
        </span>
      ),
    },
    {
      id: "papel",
      titulo: "Papel",
      interativa: true,
      celula: (m) => {
        const papel = papelDe(m);
        return (
          <span className="grid justify-items-start gap-1">
            <Select value={papel} disabled={papel === "admin"} onValueChange={(v) => changeRole.mutate({ userId: m.id, papel: v as PapelDaEquipe })}>
              <SelectTrigger className="w-[170px]" aria-label={`Papel de ${nomeDe(m)}`}>
                {/* O selo do admin é navy: o `accent` agora é o fundo claro do hover. */}
                <Badge className={papel === "admin" ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}>
                  {rotuloDoPapel(papel)}
                </Badge>
              </SelectTrigger>
              <SelectContent>
                {PAPEIS.filter((p) => p.valor !== "admin" || papel === "admin").map((p) => <SelectItem key={p.valor} value={p.valor}>{p.rotulo}</SelectItem>)}
              </SelectContent>
            </Select>
            {noRodizio(m) ? (
              <span className="text-[length:var(--via-fs-apoio)] text-[color:var(--via-tinta-2)]">Está no rodízio</span>
            ) : null}
          </span>
        );
      },
    },
    // Sem nenhum gerente, a coluna só ocuparia espaço.
    ...(gerentes.length > 0
      ? [{ id: "gerente", titulo: "Gerente", interativa: true, celula: seletorDeGerente } satisfies ColunaDaTabela<TeamMember>]
      : []),
    { id: "canais", titulo: "Canais", interativa: true, celula: canais },
    { id: "situacao", titulo: "Situação", interativa: true, celula: estadoNaCelula },
  ];

  const acoes = (m: TeamMember) => {
    const situacao = situacaoDe(m);
    const papel = papelDe(m);
    return (
      <MenuDaLinha rotulo={`Ações para ${nomeDe(m)}`} testId="usuario-acoes">
        {(situacao === "pending" || situacao === "rejected") && (
          <DropdownMenuItem disabled={approveMember.isPending} onSelect={() => aprovar(m)}>
            <UserCheck className={ICONE_MENU} strokeWidth={1.5} />
            Aprovar
          </DropdownMenuItem>
        )}
        {situacao === "pending" && (
          <DropdownMenuItem onSelect={() => setRejeitando(m)}>
            <UserX className={ICONE_MENU} strokeWidth={1.5} />
            Rejeitar
          </DropdownMenuItem>
        )}
        {situacao === "active" && papel === "admin" && distribuicao === "rodizio" && (
          <DropdownMenuItem onSelect={() => setRodizio.mutate({ userId: m.id, participa: !noRodizio(m) })}>
            <Shuffle className={ICONE_MENU} strokeWidth={1.5} />
            {noRodizio(m) ? "Tirar do rodízio" : "Pôr no rodízio"}
          </DropdownMenuItem>
        )}
        {(situacao === "active" || situacao === "inactive") && (
          <DropdownMenuItem onSelect={() => setCarteira({ acao: "repassar", membro: m })}>
            <ArrowRightLeft className={ICONE_MENU} strokeWidth={1.5} />
            Passar os clientes
          </DropdownMenuItem>
        )}
        {situacao === "active" && (
          <DropdownMenuItem onSelect={() => setCarteira({ acao: "desativar", membro: m })}>
            <UserMinus className={ICONE_MENU} strokeWidth={1.5} />
            Desativar
          </DropdownMenuItem>
        )}
        {situacao === "inactive" && (
          <DropdownMenuItem disabled={reactivateMember.isPending} onSelect={() => reactivateMember.mutate(m.id)}>
            <UserCheck className={ICONE_MENU} strokeWidth={1.5} />
            Reativar
          </DropdownMenuItem>
        )}
        {/* No celular a coluna do papel some: a troca vem para o menu. */}
        {noCelular && papel !== "admin" && PAPEIS.filter((p) => p.valor !== papel && p.valor !== "admin").map((p) => (
          <DropdownMenuItem key={p.valor} onSelect={() => changeRole.mutate({ userId: m.id, papel: p.valor })}>
            <UserCog className={ICONE_MENU} strokeWidth={1.5} />
            {`Mudar para ${p.rotulo.toLowerCase()}`}
          </DropdownMenuItem>
        ))}
      </MenuDaLinha>
    );
  };

  const limparFiltros = () => {
    setRoleFilter("all");
    setStatusFilter("all");
  };

  return (
    <section className="grid gap-4" aria-labelledby="usuarios-equipe-titulo" data-testid="usuarios-equipe">
      <CartaoTopo
        nivel={2}
        id="usuarios-equipe-titulo"
        titulo="Equipe"
        apoio="Convide, aprove quem pediu acesso e escolha o papel e os canais de cada pessoa."
        acao={
          <Botao variante="contorno" icone={<UserPlus size={18} strokeWidth={1.75} />} onClick={() => setConvidando(true)}>
            {import.meta.env.VITE_FLOWCRM_SELF_HOSTED === "true" ? "Criar usuário" : "Convidar pessoa"}
          </Botao>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Segmentado<FiltroDeSituacao>
          rotulo="Situação"
          valor={statusFilter}
          aoMudar={setStatusFilter}
          opcoes={[
            { valor: "all", rotulo: "Todos", total: doPapel.length },
            { valor: "pending", rotulo: "Pendentes", total: total("pending") },
            { valor: "active", rotulo: "Ativos", total: total("active") },
            { valor: "inactive", rotulo: "Inativos", total: total("inactive") },
          ]}
        />
        <Select value={roleFilter} onValueChange={(v) => setRoleFilter(v as FiltroDePapel)}>
          <SelectTrigger className={FILTRO} aria-label="Filtrar por papel"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os papéis</SelectItem>
            {PAPEIS.map((p) => <SelectItem key={p.valor} value={p.valor}>{p.plural}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {isError && members.length === 0 ? (
        <ErroDeLeitura titulo="Não foi possível carregar a equipe" tentando={isFetching} aoTentarDeNovo={() => void refetch()} />
      ) : (
        <Tabela<TeamMember>
          rotulo="Equipe"
          linhas={filtered}
          chave={(m) => m.id}
          colunas={colunas}
          carregando={isLoading}
          acoes={acoes}
          celular={{
            inicio: (m) => <Avatar nome={nomeDe(m)} src={m.avatar_url} tamanho="p" />,
            titulo: nomeDe,
            detalhe: (m) => [rotuloDoPapel(papelDe(m)), ESTADO_DA_SITUACAO[situacaoDe(m)].rotulo, m.email].filter(Boolean).join(" · "),
            lado: canais,
          }}
          atributosDaLinha={(m) => ({ "data-testid": "usuario-linha", "data-situacao": situacaoDe(m) })}
          apagada={(m) => noFiltro(situacaoDe(m)) === "inactive"}
          data-via-mask
          vazio={
            <EstadoVazio
              forma="tabela"
              oQueFalta="Ninguém na equipe ainda"
              porQueImporta="Convide as pessoas da empresa para atender e vender pela plataforma."
              acao={null}
              nivelTitulo={3}
              filtrado={
                filtrando
                  ? {
                      texto: "Ninguém com este filtro",
                      aoLimpar: (
                        <Botao variante="contorno" tamanho="compacto" onClick={limparFiltros}>
                          Limpar filtros
                        </Botao>
                      ),
                    }
                  : undefined
              }
            />
          }
        />
      )}

      <ConvitesAbertos aoCancelar={setCancelando} />

      <ConvidarPessoa aberto={convidando} aoFechar={() => setConvidando(false)} gerentes={gerentes} convidar={convidar} />

      <PassarCarteira
        pedido={carteira}
        equipe={ativos}
        aoFechar={() => setCarteira(null)}
        deactivateMember={deactivateMember}
        passarClientes={passarClientes}
      />

      <Confirmar
        aberto={!!conferindo}
        titulo="Aprovar sem o link do convite?"
        descricao={
          conferindo
            ? `Você convidou ${conferindo.convite.email}, mas esta conta foi criada sem o link do convite. Antes de aprovar, confirme com a pessoa que foi ela. Aprovada, entra como ${rotuloDoPapel(papelDe({ role: conferindo.convite.papel, crm_role: conferindo.convite.crm_role }))}.`
            : null
        }
        acao="Aprovar"
        aoConfirmar={async () => {
          await approveMember.mutateAsync(conferindo!.membro.id);
        }}
        aoFechar={() => setConferindo(null)}
        testId="usuario-aprovar"
      />
      <Confirmar
        aberto={!!rejeitando}
        titulo="Rejeitar este cadastro?"
        descricao={rejeitando ? `${nomeDe(rejeitando)} não entra na plataforma e o login fica bloqueado. Você pode aprovar depois.` : null}
        acao="Rejeitar"
        aoConfirmar={async () => {
          await rejectMember.mutateAsync(rejeitando!.id);
        }}
        aoFechar={() => setRejeitando(null)}
        testId="usuario-rejeitar"
      />
      <Confirmar
        aberto={!!cancelando}
        titulo="Cancelar este convite?"
        descricao={cancelando ? `O link que você mandou para ${cancelando.email} para de funcionar.` : null}
        acao="Cancelar convite"
        aoConfirmar={async () => {
          await cancelarConvite.mutateAsync(cancelando!.id);
        }}
        aoFechar={() => setCancelando(null)}
        testId="convite-cancelar"
      />
    </section>
  );
}
