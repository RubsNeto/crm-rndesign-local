// Quem abre cada caminho do app. A regra é a mesma do assistente (as telas de lá têm um teste
// contra o menu e o catálogo de Configurações), para a Ajuda e as telas não mostrarem a quem é
// da equipe um link que acaba em "Acesso restrito".
export { podeAbrirCaminho, semLinksDeAdministrador } from "../../supabase/functions/_shared/assistente/telas.ts";

/** O que aparece no lugar do link de uma tela só de administrador. */
export const SO_ADMINISTRADOR_FAZ = "Quem faz isso é um administrador. Peça a quem cuida da conta.";
