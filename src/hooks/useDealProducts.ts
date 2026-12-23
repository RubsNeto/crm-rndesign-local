import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { exigirQueGravou } from "@/lib/gravacao";
import { reler, telasDoNegocio } from "@/lib/releitura";

/** Item de produto de um deal, com o produto embutido para exibição. */
export interface DealProduct {
  id: string;
  deal_id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  /** Coluna gerada no banco (`quantity * unit_price`). Só leitura. */
  total_price: number | null;
  billing: string | null;
  product: { id: string; name: string; currency: string; billing?: string | null } | null;
}

export function useDealProducts(dealId: string | null) {
  return useQuery({
    queryKey: ["deal-products", dealId],
    enabled: !!dealId,
    refetchOnMount: true,
    queryFn: async (): Promise<DealProduct[]> => {
      const { data, error } = await supabase
        .from("deal_products")
        .select("id, deal_id, product_id, quantity, unit_price, total_price, billing, product:products(id, name, currency, billing)")
        .eq("deal_id", dealId!);
      if (error) throw error;
      return (data ?? []) as unknown as DealProduct[];
    },
  });
}

/**
 * Recalcula `deals.value` como a soma dos `total_price` dos itens.
 *
 * `deal_products.total_price` é coluna gerada, mas `deals.value` não — ele é o
 * número que aparece no Kanban, no forecast e nos relatórios. Depois de mexer
 * nos produtos, ressincronizamos o valor do deal a partir dos itens.
 */
async function syncDealValue(dealId: string) {
  const { data, error } = await supabase
    .from("deal_products")
    .select("total_price")
    .eq("deal_id", dealId);
  if (error) throw error;
  const value = (data ?? []).reduce((sum, item) => sum + Number(item.total_price ?? 0), 0);
  const { data: negocio, error: updateError } = await supabase
    .from("deals")
    .update({ value, updated_at: new Date().toISOString() })
    .eq("id", dealId)
    .select("id");
  if (updateError) throw updateError;
  exigirQueGravou(negocio, "Este negócio");
}

interface DealProductsContext {
  dealId: string;
  orgId: string | null;
}

function invalidate(queryClient: ReturnType<typeof useQueryClient>, { dealId, orgId }: DealProductsContext) {
  return reler(queryClient, [["deal-products", dealId], ...telasDoNegocio(orgId, dealId)]);
}

/** A soma sem o resto das contas com vírgula (0,1 + 0,2 daria 0,30000000000000004). */
const somarQuantidades = (a: number, b: number) => Math.round((a + b) * 1e6) / 1e6;

export function useAddDealProduct() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      dealId: string;
      productId: string;
      quantity: number;
      unitPrice: number;
    }) => {
      // Cada produto entra uma vez por negócio (o banco recusa o repetido): adicionar de novo soma
      // na quantidade. O preço combinado antes fica.
      const { data: jaTem, error: erroDoItem } = await supabase.from("deal_products").select("id, quantity")
        .eq("deal_id", input.dealId).eq("product_id", input.productId).maybeSingle();
      if (erroDoItem) throw erroDoItem;
      if (jaTem) {
        const { data, error } = await supabase.from("deal_products")
          .update({ quantity: somarQuantidades(Number(jaTem.quantity), input.quantity) }).eq("id", jaTem.id).select("id");
        if (error) throw error;
        exigirQueGravou(data, "Este negócio");
        await syncDealValue(input.dealId);
        return;
      }
      // A cobrança do item é a do produto no momento da inclusão. Sem essa leitura, uma
      // assinatura entraria como pagamento único.
      const { data: produto, error: erroDoProduto } = await supabase.from("products").select("billing")
        .eq("id", input.productId).maybeSingle();
      if (erroDoProduto) throw erroDoProduto;
      const { error } = await supabase.from("deal_products").insert({
        deal_id: input.dealId,
        product_id: input.productId,
        quantity: input.quantity,
        unit_price: input.unitPrice,
        billing: produto?.billing ?? "one_time",
      });
      if (error) throw error;
      await syncDealValue(input.dealId);
    },
    onSuccess: (_data, { dealId }) => invalidate(queryClient, { dealId, orgId }),
  });
}

export function useUpdateDealProduct() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      id: string;
      dealId: string;
      quantity?: number;
      unitPrice?: number;
    }) => {
      const patch: { quantity?: number; unit_price?: number } = {};
      if (input.quantity !== undefined) patch.quantity = input.quantity;
      if (input.unitPrice !== undefined) patch.unit_price = input.unitPrice;
      const { data, error } = await supabase.from("deal_products").update(patch).eq("id", input.id).select("id");
      if (error) throw error;
      exigirQueGravou(data, "Este negócio");
      await syncDealValue(input.dealId);
    },
    onSuccess: (_data, { dealId }) => invalidate(queryClient, { dealId, orgId }),
  });
}

export function useRemoveDealProduct() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { id: string; dealId: string }) => {
      const { data, error } = await supabase.from("deal_products").delete().eq("id", input.id).select("id");
      if (error) throw error;
      exigirQueGravou(data, "Este negócio");
      await syncDealValue(input.dealId);
    },
    onSuccess: (_data, { dealId }) => invalidate(queryClient, { dealId, orgId }),
  });
}
