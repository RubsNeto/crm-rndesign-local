// Quem chega sem nome fica no CRM com o que dá para reconhecer no lugar dele: o telefone, o
// e-mail, "Contato" ou "Sem nome". Na tela isso ajuda. Numa mensagem ("Oi 5511987654321, tudo
// bem?"), no convite da reunião ou na voz da IA, não é o nome da pessoa.
const NO_LUGAR_DO_NOME = /^(contato|sem nome)$/i;

const ehNome = (texto: string): boolean => /\p{L}/u.test(texto) && !texto.includes("@") && !NO_LUGAR_DO_NOME.test(texto);

/** O nome para falar com a pessoa. Vazio quando o cadastro não tem um. */
export function nomeDaPessoa(
  pessoa: { first_name?: string | null; last_name?: string | null } | null | undefined,
): { primeiro: string; completo: string } {
  const [primeiro, sobrenome] = [pessoa?.first_name, pessoa?.last_name].map((parte) => {
    const limpa = (parte ?? "").trim();
    return ehNome(limpa) ? limpa : "";
  });
  return { primeiro, completo: [primeiro, sobrenome].filter(Boolean).join(" ") };
}
