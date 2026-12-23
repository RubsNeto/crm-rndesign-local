type Ambiente = Record<string, string | undefined>;
export function vinculo(env: Ambiente): Promise<string>;
export function atender(
  pedido: Request,
  ambiente: Ambiente,
  pagina: () => Promise<string>,
  enviar?: typeof fetch,
): Promise<Response>;
