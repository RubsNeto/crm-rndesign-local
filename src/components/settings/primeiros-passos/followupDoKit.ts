/**
 * Se a organização já tem follow-up montado, para o Kit inicial (CFG-1): "sim" com algum passo
 * ou com a cadência ligada; "nao" só quando as duas leituras voltaram sem isso; "nao-sei"
 * enquanto lê ou quando falhou. Quem decide na hora de gravar é o `useApplyStarterKit`, com a
 * mesma regra.
 */
export type SituacaoDoFollowup = "sim" | "nao" | "nao-sei";

type Leitura<T> = { data?: T | null; isSuccess?: boolean };

export function situacaoDoFollowup(config: Leitura<{ is_active: boolean }>, passos: Leitura<readonly unknown[]>): SituacaoDoFollowup {
  if (config.data?.is_active || (passos.data?.length ?? 0) > 0) return "sim";
  if (config.isSuccess && passos.isSuccess) return "nao";
  return "nao-sei";
}
