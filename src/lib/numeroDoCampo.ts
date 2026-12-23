/**
 * O número escrito num campo, inteiro e dentro dos limites. O campo guarda o texto e só vira
 * número ao gravar: trocar pelo padrão a cada tecla não deixa apagar para escrever outro.
 * Vazio, ou sem número, fica com o que já valia.
 */
export function numeroDoCampo(texto: string, { min, max }: { min: number; max: number }, jaValia: number): number {
  const n = Number(texto);
  if (!texto.trim() || !Number.isFinite(n)) return jaValia;
  return Math.max(min, Math.min(max, Math.round(n)));
}
