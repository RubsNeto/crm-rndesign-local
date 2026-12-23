// A medição de uso é da Viver de IA. A edição do SUBIDO tem o próprio arquivo, que não manda nada.

// Telemetria Viver de IA: momento de valor no backend. Nunca quebra a função.
export function viaValor(nome: string): Promise<void> {
  try {
    if (Deno.env.get("FLOWCRM_SELF_HOSTED") === "true") return Promise.resolve();
    const envio = fetch('https://qrcizipfdygtvxivyqin.supabase.co/functions/v1/coletar', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({
        v: 1,
        sdk: 'edge',
        k: 'flow-crm',
        i: Deno.env.get('SUPABASE_URL'),
        sat: Date.now(),
        ctx: { srv: true, vl: [nome] },
        e: [{ t: 'custom', ts: Date.now(), n: nome }],
      }),
      signal: AbortSignal.timeout(3000),
    }).then((r) => r.body?.cancel(), () => undefined).then(() => undefined, () => undefined);
    const rt = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
    if (rt) {
      rt.waitUntil(envio);
      return Promise.resolve();
    }
    return envio;
  } catch {
    return Promise.resolve();
  }
}
