import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { LINHAS_POR_EMAIL, acharPorEmail, literalIlike } from "./literal.ts";

/**
 * O contato da empresa com este e-mail, sem diferença de maiúscula. O que foi juntado a outro não
 * conta, e com dois iguais vale o mais antigo. `colunas` precisa trazer o `email`.
 */
export async function contatoPorEmail<T extends { id: string; email: string | null }>(
  admin: SupabaseClient,
  orgId: string,
  email: string,
  colunas = "id, email",
): Promise<T | null> {
  if (!email.trim()) return null;
  const { data, error } = await admin.from("contacts").select(colunas).eq("org_id", orgId)
    .ilike("email", literalIlike(email.trim())).is("merged_into_id", null)
    .order("created_at", { ascending: true }).limit(LINHAS_POR_EMAIL);
  if (error) throw new Error(`não procurou o contato pelo e-mail (código ${error.code ?? "sem código"})`);
  return acharPorEmail(data as unknown as T[] | null, email);
}
