import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import type { PortasDaImportacao, RespostaDoLote } from "@/lib/importacaoSegundoPlano";
import { reler, telasDaImportacao } from "@/lib/releitura";
import type { Database } from "@/integrations/supabase/types";

export type ImportRow = Database["public"]["Tables"]["imports"]["Row"];
export type ImportRowDetail = Database["public"]["Tables"]["import_rows"]["Row"];

export function useImports() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["imports", orgId],
    enabled: !!orgId,
    // A importação pode terminar com a pessoa em outra tela.
    refetchOnMount: true,
    queryFn: async (): Promise<ImportRow[]> => {
      const { data, error } = await supabase.from("imports").select("*").eq("org_id", orgId!).order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });
}

/**
 * As portas reais da planilha: a linha de `imports` e a function import-run,
 * com o tratamento de erro de hoje. `orgId` e `userId` são os da sessão no
 * momento em que a importação começa.
 */
export function portasDaPlanilha(sessao: () => { orgId: string | null; userId: string | null }): Omit<PortasDaImportacao, "sincronizar"> {
  return {
    async criarImportacao(p) {
      const { orgId, userId } = sessao();
      if (!orgId) throw new Error("Organização não carregada. Recarregue a página.");
      const { data: imp, error } = await supabase.from("imports").insert({
        org_id: orgId, kind: p.kind, source: p.source, file_name: p.fileName, status: "pending",
        mapping: p.mapping as never, created_by: userId,
      }).select("id").single();
      if (error) throw error;
      return imp.id;
    },
    async enviarLote(importId, linhas) {
      const { data, error } = await supabase.functions.invoke("import-run", { body: { import_id: importId, rows: linhas } });
      if (error) throw await erroDeFunction(error, "Falha ao importar.");
      // A resposta boa também tem `error`: a contagem de linhas com erro (número).
      // Só o texto é falha da function.
      if (typeof data?.error === "string") throw new Error(data.error);
      return data as RespostaDoLote;
    },
    async atualizarContas(importId, stats) {
      await supabase.from("imports").update({ stats: stats as never }).eq("id", importId);
    },
    async fecharImportacao(importId, { stats, ...resto }) {
      // Como hoje: o resultado do update não é conferido (a importação já rodou).
      // Sem `stats` (falha no meio), as contas gravadas não são tocadas.
      await supabase.from("imports").update({ ...resto, ...(stats ? { stats: stats as never } : {}) }).eq("id", importId);
    },
  };
}

export function useUndoImport() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (importId: string): Promise<Record<string, number>> => {
      const { data, error } = await supabase.rpc("desfazer_importacao", { p_import: importId });
      if (error) throw error;
      return (data ?? {}) as Record<string, number>;
    },
    // Também no erro: a resposta pode se perder com a importação já desfeita.
    onSettled: () => reler(queryClient, telasDaImportacao(orgId)),
  });
}
