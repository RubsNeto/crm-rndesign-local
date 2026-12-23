// Núcleo da ensure-auth-trigger, sem nada do Deno: o index.ts liga as portas
// ao Supabase; o teste (src/lib/ensureAuthTrigger.test.ts) usa portas falsas.
//
// Qualquer visitante chama esta function (o TriggerHealthCheck do App.tsx roda
// antes do login). Por isso a resposta é só `{ ok, message }` com uma frase
// genérica (SEG-11 / ENT-11): nada de contagem de contas nem do erro do banco.
// O detalhe vai para o log.
//
// O trigger de cadastro vem antes: ele recusa a cópia que ainda não tem conta, e
// segredo e agendamento só nascem depois dela. Se a infra falha, ele já está de pé.

export const MSG_PRONTO = "Tudo pronto.";
export const MSG_ATENCAO = "A configuração do projeto precisa de atenção. O detalhe está no log da função.";

export interface ResultadoRpc<T> {
  data: T | null;
  error: { message?: string; code?: string } | null;
}

export interface PortasDoTrigger {
  /** garantir_infra_do_projeto: crons, segredo interno, realtime e modelos. */
  garantirInfra(): Promise<ResultadoRpc<{ criado?: string[] }>>;
  /** ensure_auth_trigger: cria o trigger de cadastro se ele não existe. */
  garantirTrigger(): Promise<ResultadoRpc<{ ok?: boolean; created?: boolean }>>;
  log(nivel: "info" | "erro", mensagem: string): void;
}

export interface RespostaDoTrigger {
  ok: boolean;
  message: string;
}

const PREFIXO = "[ensure-auth-trigger]";
const resposta = (ok: boolean): RespostaDoTrigger => ({ ok, message: ok ? MSG_PRONTO : MSG_ATENCAO });

export async function conferirProjeto(portas: PortasDoTrigger): Promise<RespostaDoTrigger> {
  try {
    const trigger = await portas.garantirTrigger();
    if (trigger.error) {
      portas.log("erro", `${PREFIXO} ensure_auth_trigger: ${trigger.error.message ?? trigger.error.code ?? "sem mensagem"}`);
      return resposta(false);
    }
    if (trigger.data?.created) portas.log("info", `${PREFIXO} trigger on_auth_user_created recriado`);

    // O que o remix não copia.
    const infra = await portas.garantirInfra();
    if (infra.error) {
      portas.log("erro", `${PREFIXO} infra do projeto: ${infra.error.message ?? infra.error.code ?? "sem mensagem"}`);
      return resposta(false);
    }
    const criado = infra.data?.criado ?? [];
    if (criado.length) portas.log("info", `${PREFIXO} infra recriada: ${criado.join(", ")}`);

    return resposta(trigger.data?.ok === true);
  } catch (e) {
    portas.log("erro", `${PREFIXO} falhou: ${e instanceof Error ? e.message : String(e)}`);
    return resposta(false);
  }
}
