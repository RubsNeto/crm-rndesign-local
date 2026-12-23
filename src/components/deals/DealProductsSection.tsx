import { useState } from "react";
import { toast } from "sonner";
import { Package, Plus, Trash2 } from "lucide-react";
import { EntradaDeValor } from "@/components/via";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useActiveProducts } from "@/hooks/useProducts";
import {
  useAddDealProduct, useDealProducts, useRemoveDealProduct, useUpdateDealProduct,
} from "@/hooks/useDealProducts";
import { formatCurrency } from "@/lib/format";
import { resumoValores, type ProductBilling } from "@/lib/produtos";
import { conferirValor, valorNoCampo } from "@/lib/valor";
import { textoDoErro } from "@/lib/erroNaTela";

/** A quantidade digitada. Vazia ou zero vale 1; o que não dá para entender é erro. */
function conferirQuantidade(texto: string): { quantidade: number; erro: string | null } {
  const { numero, erro } = conferirValor(texto);
  return { quantidade: numero || 1, erro };
}

/** A quantidade de um item já no negócio: grava ao sair do campo, só se mudou. */
function QuantidadeDoItem({ id, nome, quantidade, aoGravar }: {
  id: string;
  nome: string;
  quantidade: number;
  aoGravar: (quantidade: number) => void;
}) {
  const [texto, setTexto] = useState(valorNoCampo(quantidade, false));
  const [erro, setErro] = useState<string | null>(null);
  const idErro = `deal-produto-qtd-${id}-erro`;
  return (
    <>
      <EntradaDeValor
        valor={texto}
        aoMudar={(t) => {
          setTexto(t);
          setErro(null);
        }}
        centavos={false}
        className="h-8 w-20"
        aria-label={`Quantidade de ${nome}`}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? idErro : undefined}
        onBlur={() => {
          const lida = conferirQuantidade(texto);
          setErro(lida.erro);
          if (lida.erro) return;
          setTexto(valorNoCampo(lida.quantidade, false));
          if (lida.quantidade !== quantidade) aoGravar(lida.quantidade);
        }}
      />
      {erro ? <p id={idErro} className="mt-1 text-xs text-destructive">{erro}</p> : null}
    </>
  );
}

export function DealProductsSection({ dealId, currency }: { dealId: string; currency: string }) {
  const { data: items, isLoading } = useDealProducts(dealId);
  const { data: products } = useActiveProducts();
  const addProduct = useAddDealProduct();
  const updateProduct = useUpdateDealProduct();
  const removeProduct = useRemoveDealProduct();

  const [selectedProduct, setSelectedProduct] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [erroDaQuantidade, setErroDaQuantidade] = useState<string | null>(null);

  const total = (items ?? []).reduce((sum, item) => sum + Number(item.total_price ?? 0), 0);
  const resumo = resumoValores((items ?? []).map((i) => ({ quantity: i.quantity, unit_price: i.unit_price, billing: (i.billing ?? i.product?.billing ?? "one_time") as ProductBilling })));
  const temRecorrencia = resumo.mensal > 0 || resumo.porHora > 0;

  const handleAdd = async () => {
    const product = products?.find((p) => p.id === selectedProduct);
    if (!product) {
      toast.error("Escolha um produto.");
      return;
    }
    const lida = conferirQuantidade(quantity);
    if (lida.erro) {
      setErroDaQuantidade(lida.erro);
      return;
    }
    try {
      await addProduct.mutateAsync({
        dealId,
        productId: product.id,
        quantity: lida.quantidade,
        unitPrice: Number(product.price ?? 0),
      });
      setSelectedProduct("");
      setQuantity("1");
    } catch (error) {
      toast.error(
        textoDoErro(error, "Não foi possível adicionar o produto. Tente de novo.", "Não foi possível adicionar"),
      );
    }
  };

  const handleQuantity = async (id: string, quantidade: number) => {
    try {
      await updateProduct.mutateAsync({ id, dealId, quantity: quantidade });
    } catch (error) {
      toast.error(
        textoDoErro(error, "Não foi possível atualizar a quantidade. Tente de novo.", "Não foi possível atualizar"),
      );
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await removeProduct.mutateAsync({ id, dealId });
    } catch (error) {
      toast.error(
        textoDoErro(error, "Não foi possível remover o produto. Tente de novo.", "Não foi possível remover"),
      );
    }
  };

  return (
    <div className="via-card p-5">
      <div className="mb-4 flex items-center gap-2">
        <Package className="h-5 w-5" strokeWidth={1.5} style={{ color: "var(--via-text-muted)" }} />
        <h2 className="text-base font-medium" style={{ color: "var(--via-text-primary)" }}>
          Produtos e serviços
        </h2>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1 space-y-1">
          <label id="deal-produto-label" className="text-xs block" style={{ color: "var(--via-text-muted)" }}>Produto ou serviço</label>
          <Select value={selectedProduct} onValueChange={setSelectedProduct}>
            <SelectTrigger data-testid="deal-product-select" aria-labelledby="deal-produto-label">
              <SelectValue placeholder="Selecione um produto ou serviço" />
            </SelectTrigger>
            <SelectContent>
              {(products ?? []).length === 0 ? (
                <div className="px-2 py-1.5 text-sm" style={{ color: "var(--via-text-muted)" }}>
                  Nenhum item ativo. Cadastre em Produtos/Serviços.
                </div>
              ) : (
                (products ?? []).map((product) => (
                  <SelectItem key={product.id} value={product.id}>
                    {product.name} · {formatCurrency(product.price, product.currency)}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        </div>
        <div className="w-24 space-y-1">
          <label htmlFor="deal-produto-qtd" className="text-xs block" style={{ color: "var(--via-text-muted)" }}>Qtd</label>
          <EntradaDeValor
            id="deal-produto-qtd"
            data-testid="deal-product-qty"
            valor={quantity}
            aoMudar={(texto) => {
              setQuantity(texto);
              setErroDaQuantidade(null);
            }}
            centavos={false}
            aria-invalid={erroDaQuantidade ? true : undefined}
            aria-describedby={erroDaQuantidade ? "deal-produto-qtd-erro" : undefined}
          />
        </div>
        <Button onClick={handleAdd} disabled={addProduct.isPending || !selectedProduct} className="gap-1.5" data-testid="deal-product-add">
          <Plus className="h-4 w-4" strokeWidth={1.5} />
          Adicionar
        </Button>
        {erroDaQuantidade ? (
          <p id="deal-produto-qtd-erro" className="w-full text-sm text-destructive">{erroDaQuantidade}</p>
        ) : null}
      </div>

      {isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : (items ?? []).length === 0 ? (
        <p className="py-4 text-center text-sm" style={{ color: "var(--via-text-muted)" }}>
          Nenhum produto vinculado. O valor do negócio soma automaticamente os produtos adicionados aqui.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead className="w-24">Qtd</TableHead>
                <TableHead className="text-right">Unitário</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {(items ?? []).map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">{item.product?.name ?? "(produto removido)"}</TableCell>
                  <TableCell>
                    {/* A chave leva a quantidade: se ela muda por fora, o campo mostra a nova. */}
                    <QuantidadeDoItem
                      key={`${item.id}-${item.quantity}`}
                      id={item.id}
                      nome={item.product?.name ?? "produto removido"}
                      quantidade={Number(item.quantity)}
                      aoGravar={(q) => void handleQuantity(item.id, q)}
                    />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(item.unit_price, item.product?.currency ?? currency)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(item.total_price, item.product?.currency ?? currency)}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemove(item.id)}
                      aria-label={`Remover ${item.product?.name ?? "produto"}`}
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              <TableRow>
                <TableCell colSpan={3} className="text-right font-medium">Total</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">
                  {formatCurrency(total, currency)}
                  {temRecorrencia && (
                    <span className="block text-xs font-normal" style={{ color: "var(--via-text-muted)" }} data-testid="deal-products-recorrencia">
                      {resumo.avulso > 0 ? `${formatCurrency(resumo.avulso, currency)} único · ` : ""}
                      {resumo.mensal > 0 ? `${formatCurrency(resumo.mensal, currency)}/mês (${formatCurrency(resumo.anual, currency)}/ano)` : ""}
                      {resumo.porHora > 0 ? ` · ${formatCurrency(resumo.porHora, currency)} em horas` : ""}
                    </span>
                  )}
                </TableCell>
                <TableCell />
              </TableRow>
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
