import { useMemo, useState, type CSSProperties } from "react";
import { Package, Plus, Shapes, Upload } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Botao, CabecalhoDaTela, EstadoVazio, Pagina, Segmentado } from "@/components/via";
import { BuscaDaLista } from "@/components/listas/BuscaDaLista";
import { MaisAcoes } from "@/components/listas/MaisAcoes";
import { FILTRO, ICONE_DO_FILTRO } from "@/components/listas/filtros";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ErrorState } from "@/components/ErrorState";
import { ProductsTable } from "@/components/products/ProductsTable";
import { ProductFormDialog } from "@/components/products/ProductFormDialog";
import { ProductImportDialog } from "@/components/products/ProductImportDialog";
import { useBuscaNoEndereco } from "@/hooks/useBuscaNoEndereco";
import { useFiltrosNaUrl } from "@/hooks/useFiltrosNaUrl";
import { useProducts, type Product } from "@/hooks/useProducts";
import { useResultadoNaLista, type Salvo } from "@/hooks/useResultadoNaLista";
import { KIND_LABELS, type ProductKind } from "@/lib/produtos";
import { textoDoErro } from "@/lib/erroNaTela";
import { textoDeBusca } from "@/lib/textoDeBusca";

const ALL = "__all__";
const TIPOS = Object.keys(KIND_LABELS) as ProductKind[];

type Status = "todos" | "ativos" | "inativos";

/** A busca e os filtros ficam no endereço: sair da tela e voltar mantém a lista como estava. */
const PADROES = { busca: "", status: "todos", tipo: ALL };
const OPCOES = { validos: { status: ["todos", "ativos", "inativos"], tipo: [ALL, ...TIPOS] } };

const passaNoStatus = (p: Product, status: Status) =>
  status === "todos" || (status === "ativos" ? p.is_active : !p.is_active);

/** "1 item", "12 itens". */
function contagemDeItens(n: number) {
  return n === 1 ? "1 item" : `${n.toLocaleString("pt-BR")} itens`;
}

/** O aviso quando o item salvo não aparece na lista com os filtros de agora. */
function avisoDoItem(registro: Product | null, salvo: Salvo) {
  if (!registro) return salvo.criado ? "Item criado." : "Item salvo.";
  return salvo.criado
    ? "Item criado. Ele não aparece com o filtro de agora."
    : "Item salvo. Ele saiu do filtro de agora.";
}

const chaveDoItem = (p: Product) => p.id;

export default function ProductsPage() {
  const { data: products, isLoading, error, dataUpdatedAt } = useProducts();

  const [filtros, mudar] = useFiltrosNaUrl(PADROES, OPCOES);
  const { texto: search, setTexto: setSearch } = useBuscaNoEndereco(filtros.busca, (busca) => mudar({ busca }));
  const status = filtros.status as Status;
  const kindFilter = filtros.tipo;
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  // Busca e tipo primeiro: a contagem de cada status diz quantos aparecem ao escolhê-lo.
  const semStatus = useMemo(() => {
    const term = textoDeBusca(search.trim());
    return (products ?? []).filter((product) => {
      if (kindFilter !== ALL && (product.kind ?? "product") !== kindFilter) return false;
      if (!term) return true;
      return textoDeBusca([product.name, product.description].filter(Boolean).join(" ")).includes(term);
    });
  }, [products, search, kindFilter]);

  const filtered = useMemo(() => semStatus.filter((p) => passaNoStatus(p, status)), [semStatus, status]);

  const opcoesDeStatus = useMemo(
    (): { valor: Status; rotulo: string; total: number }[] => [
      { valor: "todos", rotulo: "Todos", total: semStatus.length },
      { valor: "ativos", rotulo: "Ativos", total: semStatus.filter((p) => p.is_active).length },
      { valor: "inativos", rotulo: "Inativos", total: semStatus.filter((p) => !p.is_active).length },
    ],
    [semStatus],
  );

  // Depois de salvar: a linha brilha se aparece; se um filtro a esconde, avisa.
  const { marcar, destaque } = useResultadoNaLista({
    todos: products,
    versao: dataUpdatedAt,
    visiveis: filtered,
    chave: chaveDoItem,
    avisoSeEscondido: avisoDoItem,
  });

  const isFiltered = search.trim() !== "" || status !== "todos" || kindFilter !== ALL;
  // Lista vazia sem filtro: o estado vazio leva a ação principal e o "Novo item" do topo recua.
  const semItens = !isLoading && (products?.length ?? 0) === 0 && !isFiltered;

  const limparFiltros = () => {
    setSearch("");
    mudar(PADROES);
  };

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (product: Product) => {
    setEditing(product);
    setFormOpen(true);
  };

  const vazio = (
    <EstadoVazio
      forma="tabela"
      icone={<Package size={20} strokeWidth={1.5} />}
      oQueFalta="Nenhum produto ou serviço ainda"
      porQueImporta={
        isFiltered
          ? "Mude os filtros ou limpe para ver todos os itens."
          : "Cadastre o que você vende para ligar aos negócios e calcular o valor sozinho."
      }
      acao={
        <Botao icone={<Plus size={18} strokeWidth={1.75} />} onClick={openCreate}>
          Novo item
        </Botao>
      }
      filtrado={
        isFiltered
          ? {
              texto: "Nenhum item com estes filtros",
              aoLimpar: (
                <Botao variante="contorno" tamanho="compacto" onClick={limparFiltros}>
                  Limpar filtros
                </Botao>
              ),
            }
          : undefined
      }
    />
  );

  return (
    <AppShell>
      <Pagina>
        <CabecalhoDaTela
          titulo="Produtos e serviços"
          resumo={products ? contagemDeItens(products.length) : undefined}
          acoes={
            <>
              <MaisAcoes testId="products-mais">
                <DropdownMenuItem onSelect={() => setImportOpen(true)}>
                  <Upload className="mr-2 h-4 w-4" strokeWidth={1.5} />
                  Importar produtos
                </DropdownMenuItem>
              </MaisAcoes>
              <Botao
                variante={semItens ? "contorno" : "principal"}
                icone={<Plus size={18} strokeWidth={1.75} />}
                onClick={openCreate}
                data-testid="product-new"
              >
                Novo item
              </Botao>
            </>
          }
        >
          <div className="flex w-full flex-wrap items-center gap-2">
            <BuscaDaLista
              id="busca-produtos"
              rotulo="Buscar produtos e serviços"
              placeholder="Nome ou descrição"
              valor={search}
              aoMudar={setSearch}
              testId="product-search"
            />
            <Segmentado<Status>
              rotulo="Filtrar por status"
              opcoes={opcoesDeStatus}
              valor={status}
              aoMudar={(novo) => mudar({ status: novo })}
              testId="product-status-filter"
            />
            <Select value={kindFilter} onValueChange={(novo) => mudar({ tipo: novo })}>
              <SelectTrigger className={FILTRO} aria-label="Filtrar por tipo" data-testid="product-kind-filter">
                <Shapes className={ICONE_DO_FILTRO} strokeWidth={1.75} aria-hidden="true" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos os tipos</SelectItem>
                {TIPOS.map((k) => (
                  <SelectItem key={k} value={k}>{KIND_LABELS[k]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CabecalhoDaTela>

        {error && (
          <ErrorState
            title="Não foi possível carregar os produtos"
            message={
              <>
                {textoDoErro(error, "")} Recarregue a página.
              </>
            }
          />
        )}

        <div data-entrada style={{ "--via-ordem": 2 } as CSSProperties}>
          <ProductsTable
            products={filtered}
            isLoading={isLoading}
            vazio={vazio}
            onEdit={openEdit}
            destaque={destaque}
          />
        </div>
      </Pagina>

      <ProductFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        product={editing}
        onAbrirExistente={(p) => setEditing(p)}
        aoSalvar={marcar}
      />
      <ProductImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </AppShell>
  );
}
