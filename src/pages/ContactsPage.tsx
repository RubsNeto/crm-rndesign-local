import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft, ArrowRightLeft, ArrowUpDown, Copy, Download, Plus, Tags, Upload, UserRound, UsersRound,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Botao, CabecalhoDaTela, Pagina, Segmentado } from "@/components/via";
import { BuscaDaLista } from "@/components/listas/BuscaDaLista";
import { FimDaLista } from "@/components/listas/FimDaLista";
import { FILTRO, ICONE_DO_FILTRO } from "@/components/listas/filtros";
import { MaisAcoes } from "@/components/listas/MaisAcoes";
import { ErrorState } from "@/components/ErrorState";
import { BarraDeSelecao } from "@/components/contacts/BarraDeSelecao";
import { ContactsTable } from "@/components/contacts/ContactsTable";
import { ContactDrawer } from "@/components/contacts/ContactDrawer";
import { ContactFormDialog } from "@/components/contacts/ContactFormDialog";
import { ContactImportDialog } from "@/components/contacts/ContactImportDialog";
import { DuplicatesDialog } from "@/components/contacts/DuplicatesDialog";
import { TagsPanel } from "@/components/contacts/TagsPanel";
import { GroupsPanel } from "@/components/contacts/GroupsPanel";
import { PassarClientes } from "@/components/contacts/PassarClientes";
import { contagemDeContatos } from "@/components/contacts/contato";
import { marcarNaLista } from "@/components/contacts/selecao";
import { useBuscaNoEndereco } from "@/hooks/useBuscaNoEndereco";
import { CONTACT_STATUS_LABEL, type Contact, type ContactStatus } from "@/hooks/useContacts";
import { useFiltrosNaUrl } from "@/hooks/useFiltrosNaUrl";
import {
  SEM_RESPONSAVEL, lerIdsDaLista, lerListaInteira, useContagemDeContatos, useListaDeContatos, type FiltroDeContatos,
} from "@/hooks/useListaDeContatos";
import { useMeuAlcance } from "@/hooks/useMeuAlcance";
import { useNomeDoResponsavel } from "@/hooks/useNomeDoResponsavel";
import { useResponsaveis } from "@/hooks/useResponsaveis";
import { useResultadoNaLista, type Salvo } from "@/hooks/useResultadoNaLista";
import { downloadCsv, toCsv } from "@/lib/csv";
import { rotuloDaOrigem } from "@/lib/origem";
import { ORDEM_POR_PONTUACAO } from "@/lib/pontuacao";

const TODOS = "todos";
type FiltroDeStatus = typeof TODOS | ContactStatus;
const STATUSES = Object.keys(CONTACT_STATUS_LABEL) as ContactStatus[];

/**
 * Grupos e Tags saíram das abas: são gestão, não filtro. Abrem pelo "Mais ações" no
 * lugar da lista, e a vista fica no endereço (`?vista=grupos`) para o "voltar" do
 * navegador voltar à lista.
 */
type Vista = "lista" | "grupos" | "tags";
/**
 * A busca, os filtros e a ordem também ficam no endereço: abrir a ficha e voltar mantém a lista, o
 * antigo /lead-scoring abre `?ordem=pontuacao`, e o link da carteira de alguém pode ser mandado.
 */
type OrdemDaLista = "recentes" | typeof ORDEM_POR_PONTUACAO;
const PADROES = { vista: "lista", ordem: "recentes", responsavel: TODOS, status: TODOS, busca: "" } as const satisfies {
  vista: Vista; ordem: OrdemDaLista; responsavel: string; status: FiltroDeStatus; busca: string;
};
const OPCOES = {
  validos: {
    vista: ["lista", "grupos", "tags"] as const,
    ordem: ["recentes", ORDEM_POR_PONTUACAO] as const,
    status: [TODOS, ...STATUSES] as const,
  },
};
const OPCOES_DE_ORDEM: readonly { valor: OrdemDaLista; rotulo: string }[] = [
  { valor: "recentes", rotulo: "Mais recentes" },
  { valor: ORDEM_POR_PONTUACAO, rotulo: "Maior pontuação" },
];
const TITULO: Record<Vista, string> = { lista: "Contatos", grupos: "Grupos de contatos", tags: "Tags" };

/** A ordem da animação de entrada (não confundir com a ordem da lista). */
const entrada = (n: number) => ({ "--via-ordem": n }) as CSSProperties;
const ID_DA_BUSCA = "busca-contatos";
const chave = (c: Contact) => c.id;
const NENHUM: readonly Contact[] = [];
const NENHUM_MARCADO: ReadonlySet<string> = new Set();

/** Quem saiu da lista pelo menu volta com o "voltar" do navegador; quem chegou pelo link, não. */
function veioDaLista(state: unknown): boolean {
  return typeof state === "object" && state !== null && (state as { daLista?: unknown }).daLista === true;
}

export default function ContactsPage() {
  const [naUrl, mudar] = useFiltrosNaUrl(PADROES, OPCOES);
  const vista = naUrl.vista as Vista;
  const ordem = naUrl.ordem as OrdemDaLista;
  const status = naUrl.status as FiltroDeStatus;
  const donoNaUrl = naUrl.responsavel;
  // A busca, os filtros e a ordem são feitos no servidor, sobre a base inteira.
  const { texto: search, setTexto: setSearch, parado: busca } = useBuscaNoEndereco(naUrl.busca, (nova) => mudar({ busca: nova }));
  const location = useLocation();
  const navigate = useNavigate();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [duplicatesOpen, setDuplicatesOpen] = useState(false);
  const [novoGrupo, setNovoGrupo] = useState(false);
  const [passando, setPassando] = useState<"lista" | "marcados" | null>(null);
  // Quem volta para a lista pelo botão continua de onde parou: na busca.
  const focarBusca = useRef(false);

  useEffect(() => {
    if (vista !== "lista" || !focarBusca.current) return;
    focarBusca.current = false;
    document.getElementById(ID_DA_BUSCA)?.focus();
  }, [vista]);

  const { soOsMeus, veSemResponsavel } = useMeuAlcance();
  const responsaveis = useResponsaveis();
  const nomeDoResponsavel = useNomeDoResponsavel();
  // Quem não vê os colegas não filtra por eles, e um id que não é da equipe não esvazia a lista.
  const dono =
    donoNaUrl !== TODOS && responsaveis.mostrar &&
    (donoNaUrl === SEM_RESPONSAVEL ? veSemResponsavel : responsaveis.opcoes.some((o) => o.id === donoNaUrl))
      ? donoNaUrl
      : null;

  const filtro = useMemo<FiltroDeContatos>(
    () => ({ busca: busca.trim(), status: status === TODOS ? null : status, responsavel: dono, ordem }),
    [busca, status, dono, ordem],
  );
  const {
    contatos, isLoading, error, dataUpdatedAt, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError,
    fetchNextPage,
  } = useListaDeContatos(filtro);

  // Os marcados valem para a lista da tela: mudou a busca ou um filtro, a marcação começa de novo, e
  // ninguém exclui quem não está vendo.
  const lista = [filtro.busca, filtro.status, filtro.responsavel].join("|");
  const [marcacao, setMarcacao] = useState({ lista, ids: NENHUM_MARCADO, todos: false });
  const marcados = marcacao.lista === lista ? marcacao.ids : NENHUM_MARCADO;
  const ultimoMarcado = useRef<string | null>(null);
  const [marcandoTodos, setMarcandoTodos] = useState(false);
  const aoMarcar = (id: string, comShift: boolean) => {
    const daTela = (contatos ?? NENHUM).map(chave);
    setMarcacao({ lista, ids: marcarNaLista(marcados, daTela, id, comShift ? ultimoMarcado.current : null), todos: false });
    ultimoMarcado.current = id;
  };
  const desmarcar = () => setMarcacao({ lista, ids: NENHUM_MARCADO, todos: false });
  const marcarTodos = async () => {
    setMarcandoTodos(true);
    try {
      const ids = hasNextPage ? await lerIdsDaLista(filtro) : (contatos ?? NENHUM).map(chave);
      setMarcacao({ lista, ids: new Set(ids), todos: true });
    } catch {
      toast.error("Não foi possível marcar a lista inteira. Tente de novo.");
    } finally {
      setMarcandoTodos(false);
    }
  };
  const faltaMarcar = !marcacao.todos && (hasNextPage || (contatos ?? NENHUM).some((c) => !marcados.has(c.id)));

  // A contagem de cada status é sobre todos os contatos: a busca não muda os números do seletor.
  const { data: contagem } = useContagemDeContatos(dono);
  const total = contagem?.total ?? 0;

  const opcoesDeStatus = useMemo(
    () => [
      { valor: TODOS as FiltroDeStatus, rotulo: "Todos", total },
      ...STATUSES.map((st) => ({ valor: st as FiltroDeStatus, rotulo: CONTACT_STATUS_LABEL[st], total: contagem?.[st] ?? 0 })),
    ],
    [contagem, total],
  );

  const comFiltro = status !== TODOS || dono !== null;
  const filtrado = search.trim() !== "" || comFiltro;

  const { marcar, destaque } = useResultadoNaLista({
    todos: contatos,
    versao: dataUpdatedAt,
    visiveis: contatos ?? NENHUM,
    chave,
    avisoSeEscondido: (_registro, { criado }) => {
      if (!filtrado) return criado ? "Contato criado." : "Contato salvo.";
      return criado
        ? "Contato criado. Ele não aparece com o filtro de agora."
        : "Contato salvo. Ele saiu do filtro de agora.";
    },
  });

  const limparFiltros = useCallback(() => {
    setSearch("");
    mudar({ busca: "", status: TODOS, responsavel: TODOS });
  }, [mudar, setSearch]);
  // Lista vazia sem filtro: o estado vazio leva a ação principal e o "Novo contato" do topo recua.
  const semContatos = vista === "lista" && !isLoading && total === 0 && !filtrado;

  const abrirVista = (destino: Exclude<Vista, "lista">) => {
    // Da lista, um passo novo no histórico; de Grupos para Tags, troca no lugar: o "voltar" segue indo para a lista.
    if (vista === "lista") mudar({ vista: destino }, { historico: "push", state: { daLista: true } });
    else mudar({ vista: destino });
  };

  const voltarParaLista = () => {
    focarBusca.current = true;
    if (veioDaLista(location.state)) navigate(-1);
    else mudar({ vista: "lista" });
  };

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (contact: Contact) => {
    setEditing(contact);
    setFormOpen(true);
    setSelectedId(null);
  };

  const handleExport = async () => {
    if (!contatos?.length) {
      toast.error("Não há contatos para exportar com o filtro atual.");
      return;
    }
    // Vão todos os do filtro, também os que ainda não apareceram na rolagem.
    let todos: Contact[];
    try {
      todos = hasNextPage ? await lerListaInteira(filtro) : [...contatos];
    } catch {
      toast.error("Não foi possível exportar a lista. Tente de novo.");
      return;
    }
    downloadCsv(
      "contatos.csv",
      toCsv(
        [
          "Nome", "Sobrenome", "E-mail", "Telefone", "WhatsApp", "Cargo", "Empresa", "Status", "Responsável",
          "Pontuação", "Origem", "Tags",
        ],
        todos.map((c) => [
          c.first_name,
          c.last_name,
          c.email,
          c.phone,
          c.whatsapp_phone,
          c.title,
          c.company?.name,
          CONTACT_STATUS_LABEL[c.status],
          c.owner_id ? nomeDoResponsavel(c.owner_id).replace(/ \(você\)$/, "") : "",
          c.lead_score,
          c.source ? rotuloDaOrigem(c.source) : "",
          c.contact_tags.map((ct) => ct.tag?.name).filter(Boolean).join(", "),
        ]),
      ),
    );
    // O arquivo vai para a pasta de downloads, fora da tela: aqui o aviso fica.
    toast.success(todos.length === 1 ? "1 contato exportado." : `${todos.length.toLocaleString("pt-BR")} contatos exportados.`);
  };

  const podePassar = responsaveis.mostrar && responsaveis.podeEscolher;
  const abrirPassar = () => {
    if (contatos?.length) setPassando("lista");
    else toast.error("Não há contatos para passar com o filtro atual.");
  };

  return (
    <AppShell>
      <Pagina>
        {/* Acima do título, como o "Contatos" da ficha. A margem negativa igual ao recuo do
            botão alinha o ícone com o título. */}
        {vista !== "lista" ? (
          <Botao
            variante="discreto"
            tamanho="compacto"
            icone={<ArrowLeft size={18} strokeWidth={1.5} />}
            onClick={voltarParaLista}
            className="-ml-[var(--via-esp-4)] justify-self-start"
            data-testid="contacts-voltar"
          >
            Voltar para os contatos
          </Botao>
        ) : null}
        <CabecalhoDaTela
          titulo={TITULO[vista]}
          resumo={vista === "lista" && contagem ? contagemDeContatos(total) : undefined}
          acoes={
            <>
              <MaisAcoes testId="contacts-mais">
                <DropdownMenuItem onSelect={() => setImportOpen(true)}>
                  <Upload className="mr-2 h-4 w-4" strokeWidth={1.5} />
                  Importar contatos
                </DropdownMenuItem>
                {/* Só na lista: em Grupos e Tags a busca e o status não estão à vista, e o
                    arquivo sairia com um filtro que a pessoa não vê. */}
                {vista === "lista" ? (
                  <DropdownMenuItem onSelect={() => void handleExport()}>
                    <Download className="mr-2 h-4 w-4" strokeWidth={1.5} />
                    Exportar a lista
                  </DropdownMenuItem>
                ) : null}
                {vista === "lista" && podePassar ? (
                  <DropdownMenuItem onSelect={abrirPassar} data-testid="contacts-passar">
                    <ArrowRightLeft className="mr-2 h-4 w-4" strokeWidth={1.5} />
                    Passar para outra pessoa
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onSelect={() => setDuplicatesOpen(true)} data-testid="contacts-check-duplicates">
                  <Copy className="mr-2 h-4 w-4" strokeWidth={1.5} />
                  Verificar duplicatas
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {/* A vista aberta não aparece no menu: levaria para onde a pessoa já está. */}
                {vista !== "grupos" ? (
                  <DropdownMenuItem onSelect={() => abrirVista("grupos")} data-testid="contacts-grupos">
                    <UsersRound className="mr-2 h-4 w-4" strokeWidth={1.5} />
                    Grupos
                  </DropdownMenuItem>
                ) : null}
                {vista !== "tags" ? (
                  <DropdownMenuItem onSelect={() => abrirVista("tags")} data-testid="contacts-tags">
                    <Tags className="mr-2 h-4 w-4" strokeWidth={1.5} />
                    Tags
                  </DropdownMenuItem>
                ) : null}
              </MaisAcoes>
              {/* A ação principal é a da vista: o contato novo aparece destacado na lista, e o
                  grupo novo, em Grupos. */}
              {vista === "lista" ? (
                <Botao
                  variante={semContatos ? "contorno" : "principal"}
                  icone={<Plus size={18} strokeWidth={1.75} />}
                  onClick={openCreate}
                  data-testid="contact-new"
                >
                  Novo contato
                </Botao>
              ) : vista === "grupos" ? (
                <Botao icone={<Plus size={18} strokeWidth={1.75} />} onClick={() => setNovoGrupo(true)} data-testid="group-new">
                  Novo grupo
                </Botao>
              ) : null}
            </>
          }
        >
          {vista === "lista" ? (
            <>
              <BuscaDaLista
                id={ID_DA_BUSCA}
                rotulo="Buscar contatos"
                placeholder="Nome, e-mail, telefone ou empresa"
                valor={search}
                aoMudar={setSearch}
                testId="contact-search"
              />
              <Segmentado<FiltroDeStatus>
                rotulo="Filtrar por status"
                opcoes={opcoesDeStatus}
                valor={status}
                aoMudar={(novo) => mudar({ status: novo })}
                testId="contact-status"
              />
              {/* Responsável e ordem descem juntos quando a linha enche, e a largura fixa impede o
                  filtro de trocar de linha conforme o nome escolhido. */}
              <div className="flex w-full min-w-0 gap-3 sm:w-auto">
                {responsaveis.mostrar ? (
                  <Select value={dono ?? TODOS} onValueChange={(v) => mudar({ responsavel: v })}>
                    <SelectTrigger className={`${FILTRO} sm:w-[13.75rem] [&>span]:flex-1 [&>span]:text-left`} aria-label="Filtrar por responsável" data-testid="contact-responsavel">
                      <UserRound className={ICONE_DO_FILTRO} strokeWidth={1.75} aria-hidden="true" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={TODOS}>Todos os responsáveis</SelectItem>
                      {responsaveis.opcoes.map((o) => <SelectItem key={o.id} value={o.id}>{o.rotulo}</SelectItem>)}
                      {veSemResponsavel ? <SelectItem value={SEM_RESPONSAVEL}>Sem responsável</SelectItem> : null}
                    </SelectContent>
                  </Select>
                ) : null}
                {/* Trocar a ordem não cria passo no "voltar": o useFiltrosNaUrl troca no lugar.
                    aria-label porque o combobox do Radix não tira nome do valor (axe: button-name). */}
                <Select value={ordem} onValueChange={(v) => mudar({ ordem: v })}>
                  <SelectTrigger className={FILTRO} aria-label="Ordenar contatos" data-testid="contact-ordem">
                    <ArrowUpDown className={ICONE_DO_FILTRO} strokeWidth={1.75} aria-hidden="true" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {OPCOES_DE_ORDEM.map((o) => (
                      <SelectItem key={o.valor} value={o.valor}>{o.rotulo}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          ) : null}
        </CabecalhoDaTela>

        {error && <ErrorState title="Não foi possível carregar os contatos" error={error} />}

        <div data-entrada style={entrada(2)}>
          {vista === "grupos" ? (
            <GroupsPanel novoAberto={novoGrupo} aoMudarNovo={setNovoGrupo} />
          ) : vista === "tags" ? (
            <TagsPanel />
          ) : (
            <>
              <ContactsTable
                contacts={contatos ?? NENHUM}
                isLoading={isLoading}
                isFiltered={filtrado}
                soPelaBusca={filtrado && !comFiltro}
                onClearFilters={limparFiltros}
                onSelect={setSelectedId}
                onEdit={openEdit}
                onCreate={openCreate}
                destaque={destaque}
                porPontuacao={ordem === ORDEM_POR_PONTUACAO}
                nomeDoResponsavel={responsaveis.mostrar ? nomeDoResponsavel : undefined}
                soOsMeus={soOsMeus}
                marcados={marcados}
                aoMarcar={aoMarcar}
              />
              <FimDaLista
                temMais={!!hasNextPage && !isPlaceholderData}
                carregando={isFetchingNextPage}
                falhou={isFetchNextPageError}
                aoPedir={() => void fetchNextPage()}
              />
              {marcados.size > 0 ? (
                <BarraDeSelecao
                  ids={[...marcados]}
                  aoMarcarTodos={faltaMarcar ? () => void marcarTodos() : undefined}
                  marcandoTodos={marcandoTodos}
                  aoPassar={podePassar ? () => setPassando("marcados") : undefined}
                  aoLimpar={desmarcar}
                  aoCriarTag={() => abrirVista("tags")}
                />
              ) : null}
            </>
          )}
        </div>
      </Pagina>

      <ContactDrawer
        contactId={selectedId}
        onOpenChange={(open) => !open && setSelectedId(null)}
        onEdit={openEdit}
      />
      <ContactFormDialog open={formOpen} onOpenChange={setFormOpen} contact={editing} aoSalvar={marcar} />
      <ContactImportDialog open={importOpen} onOpenChange={setImportOpen} />
      <DuplicatesDialog open={duplicatesOpen} onOpenChange={setDuplicatesOpen} />
      <PassarClientes
        aberto={passando !== null}
        aoFechar={() => setPassando(null)}
        filtro={filtro}
        marcados={passando === "marcados" ? [...marcados] : undefined}
        aoPassar={desmarcar}
      />
    </AppShell>
  );
}
