// Servidor e Edge. A configuração vem do ambiente da própria instalação.
// Não importar o app, iniciar sessão ou fazer preparo antes desta decisão.
const uuid = (id) => typeof id === "string" && id !== "00000000-0000-0000-0000-000000000000" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);

export async function consultarModo(instancia, limiteMs = 1200) {
  const erro = { modo: "indisponivel" };
  const controle = new AbortController();
  let relogio;
  try {
    const { ref, canal, url, cliente, projeto, sha } = instancia;
    if (typeof ref !== "string" || !/^[a-z0-9]{20}$/.test(ref) || !["via", "subido"].includes(canal) ||
        typeof url !== "string" || (projeto !== undefined && !uuid(projeto)) ||
        (sha !== undefined && (typeof sha !== "string" || !/^[0-9a-f]{40}$/.test(sha)))) return erro;
    const direto = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/.exec(url);
    const proxy = /^https:\/\/c--([a-f0-9-]{36})(?:-prod)?\.lovable\.cloud\/?$/.exec(url);
    const autoHospedado = instancia.autoHospedado === true && (url === "http://127.0.0.1:57421" || /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(url));
    if (!autoHospedado && direto?.[1] !== ref && !uuid(proxy?.[1])) return erro;

    const prazo = new Promise((resolver) => {
      relogio = setTimeout(() => { resolver(null); controle.abort(); }, limiteMs);
    });
    const leitura = cliente(url).rpc("modo_distribuicao", { p_ref: ref, p_canal: canal })
      .abortSignal(controle.signal);
    const r = await Promise.race([leitura, prazo]);
    if (r?.error !== null || !r.data || typeof r.data !== "object" || Array.isArray(r.data)) return erro;
    const { data } = r;
    const campos = Object.keys(data);
    if (campos.length === 1 && campos.includes("modo") && ["nova", "normal"].includes(data.modo)) {
      return { modo: data.modo };
    }
    if (campos.length === 2 && campos.includes("modo") && campos.includes("projeto") &&
        data.modo === "modelo" && uuid(data.projeto) && (projeto === undefined || projeto === data.projeto)) {
      return { modo: "modelo", projeto: data.projeto, sha };
    }
    return erro;
  } catch {
    return erro;
  } finally {
    clearTimeout(relogio);
  }
}

function pagina(pedido, instancia) {
  if (!["GET", "HEAD"].includes(pedido.method) || pedido.headers.has("x-tsr-serverfn")) return false;
  try {
    const caminho = decodeURIComponent(new URL(pedido.url).pathname).replaceAll("\\", "/");
    if (/^\/+(?:api|_serverFn|functions|rest|auth\/v1|rpc|trpc|graphql|webhooks?)(?:\/|$)/i.test(caminho)) return false;
    return !instancia?.ehApi || instancia.ehApi(pedido, caminho) === false;
  } catch {
    return false;
  }
}

// Encerrar a requisição se houver resposta. Somente "normal" autoriza o
// preparo automático. A instalação nova tem um fluxo explícito de cadastro.
export async function antesDoPreparo(pedido, instancia) {
  const estado = await consultarModo(instancia, pagina(pedido, instancia) || instancia.ehPrimeiroCadastro?.(pedido) ? 8000 : 1200);
  if (estado.modo === "normal") return { resposta: null, preparar: true };
  const navegacao = pagina(pedido, instancia);
  if (estado.modo === "nova" && (navegacao ||
      (pedido.method === "POST" && instancia.ehPrimeiroCadastro?.(pedido) === true))) {
    return { resposta: null, preparar: false };
  }
  const modelo = estado.modo === "modelo";
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
  });
  if (!modelo) headers.set("Retry-After", "5");
  if (navegacao) headers.set("Content-Type", "text/html; charset=utf-8");
  const status = modelo ? (navegacao ? 200 : 403) : 503;
  const html = !navegacao || pedido.method === "HEAD" ? null : modelo
    ? aviso(estado, pedido.headers.get("Sec-Fetch-Dest") !== "document")
    : documento("Indisponível", '<main><article><h1>Não conseguimos abrir o aplicativo.</h1><p>Aguarde alguns segundos e atualize esta página.</p></article></main>');
  return { resposta: new Response(html, { status, headers }), preparar: false };
}

// O Lovable injeta a revisão mesmo quando não a entrega ao servidor.
// A Oficina exige um único data-commit-sha quando o cabeçalho vem abreviado.
function aviso({ projeto }, previa) {
  const destino = `https://lovable.dev/projects/${projeto}/remix`;
  const guia = `<p class="guia" data-distribuicao-orientacao="1">
    <span class="balao">Clique em <strong lang="en">Remix</strong> <small>no canto superior direito</small></span>
    <svg class="seta" aria-hidden="true" width="76" height="58" viewBox="0 0 76 58" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4 50C36 50 56 34 56 5M42 19L56 5L70 19"/>
    </svg>
  </p>`;
  const passo = `<p class="passo"><span>Confirme em <strong lang="en">Remix project</strong>.</span> Se aparecer <strong lang="en">Open original project</strong>, essa opção volta ao modelo.</p>`;
  return documento("Crie sua cópia no Lovable", `<main class="${previa ? "previa" : "direta"}" data-distribuicao-modelo="1">
    ${previa ? guia : ""}
    <article>
      <h1>Você abriu o modelo.</h1>
      <p>Faça uma cópia no seu espaço do Lovable para começar.</p>
      ${previa ? passo + '<p class="alternativa">Não vê o botão ou voltou aqui após o login?</p>' : ""}
      <a data-distribuicao-remix="1" href="${destino}" target="_blank" rel="noopener noreferrer">Criar minha cópia no Lovable
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M13 5h6v6M19 5l-9 9M9 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3"/>
        </svg>
      </a>
      ${previa ? "" : passo + '<p class="alternativa" data-distribuicao-orientacao="1">Na prévia do Lovable, você também pode usar <strong lang="en">Remix</strong> no canto superior direito.</p>'}
      <details><summary>A aba não abriu? Copie o link</summary><code tabindex="0">${destino}</code></details>
    </article>
    <footer>Já fez sua cópia? Abra o projeto no seu espaço do Lovable.</footer>
  </main>`);
}

function documento(titulo, corpo) {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${titulo}</title>
<style>
  *{box-sizing:border-box}
  :root{--tinta:#101930;--apoio:#515d72;--borda:#dbe1ee;--fundo:#f4f6fa}
  body{margin:0;color:var(--tinta);background:var(--fundo);font:15px/1.5 system-ui,sans-serif}
  main{display:flex;flex-direction:column;align-items:center;min-height:100vh;min-height:100svh;
    padding:24px 0;text-align:center;overflow-wrap:anywhere}
  article,footer{width:min(calc(100% - 32px),478px)}
  article{margin-top:auto;border-radius:28px;background:white;padding:34px 38px 24px;
    box-shadow:0 14px 46px #0e153111,0 2px 8px #0e153108}
  article:last-child{margin-bottom:auto}
  h1{font-size:clamp(23px,5vw,28px);letter-spacing:-.04em;line-height:1.14;margin:0 auto 10px;text-wrap:balance}
  p{color:var(--apoio);margin:0 auto;text-wrap:balance}
  strong{color:var(--tinta);font-weight:600}
  a{display:flex;align-items:center;justify-content:center;gap:9px;min-height:52px;background:var(--tinta);
    color:white;border-radius:32px;padding:12px 14px;margin:24px auto 16px;text-decoration:none;
    font-weight:600;box-shadow:0 6px 14px #0e153123;transition:transform .2s,box-shadow .2s}
  svg{display:block;flex:none}
  a:hover{box-shadow:0 8px 20px #0e153130;transform:translateY(-2px)}
  :focus-visible{outline:2px solid var(--tinta);outline-offset:4px}
  .passo,details,.alternativa,footer{font-size:13px;line-height:1.55}
  .previa{padding-top:0;background:radial-gradient(ellipse 320px 180px at calc(100% - 44px) 0,white 18%,transparent)}
  .guia{position:relative;width:100%;display:flex;justify-content:flex-end;
    padding:18px 108px 24px 12px;pointer-events:none;text-align:left;line-height:1.3}
  .balao{min-width:0;padding:12px 18px;color:white;background:var(--tinta);border-radius:18px 18px 0 18px;
    box-shadow:0 8px 20px #0e153123;font-size:17px;font-weight:600;letter-spacing:-.025em}
  .guia strong{color:inherit;font-weight:750}
  .balao small{display:block;font-size:13px;letter-spacing:0;margin-top:2px;font-weight:400;color:var(--borda)}
  .seta{position:absolute;top:0;right:24px;color:var(--tinta)}
  .guia:before{content:"";position:absolute;top:-38px;right:6px;width:76px;height:76px;
    border-radius:50%;background:var(--tinta);opacity:0}
  .previa .passo{margin-top:16px}
  .passo span{display:block;font-size:16px;color:var(--tinta);margin-bottom:5px}
  .alternativa{margin-top:18px;padding-top:16px;border-top:1px solid var(--borda)}
  .previa a{background:white;box-shadow:inset 0 0 0 1px var(--borda);color:var(--tinta);margin:8px auto 0}
  .previa a:hover{box-shadow:inset 0 0 0 1px var(--tinta)}
  @keyframes apontar{0%,100%{transform:translateY(0)}50%{transform:translateY(7px)}}
  @keyframes pulso{0%,40%{opacity:0;transform:scale(.32)}60%{opacity:.13}100%{opacity:0;transform:scale(1)}}
  @media(prefers-reduced-motion:no-preference){
    .seta{animation:apontar 1.45s ease-in-out 3}
    .guia:before{animation:pulso 1.45s ease-out 3}}
  @media(prefers-reduced-motion:reduce){a,a:hover{transition:none;transform:none}}
  details{color:var(--apoio)}
  summary{min-height:44px;cursor:pointer;text-decoration:underline;text-underline-offset:3px;padding:14px 0 0}
  code{display:block;padding:10px;margin-top:10px;background:var(--fundo);border-radius:8px;
    text-align:left;font-size:12px;overflow-wrap:anywhere;user-select:all;-webkit-user-select:all}
  footer{margin:19px 0 auto;color:var(--apoio);text-wrap:balance}
  @media(max-width:420px){
    article{padding:24px 18px 20px}a{font-size:14px;letter-spacing:-.02em;padding-inline:8px;gap:5px}
    .guia{padding:14px 92px 20px 10px}.balao{font-size:16px;padding:10px 14px}.seta{width:62px;height:54px;right:28px}
    article,footer{width:calc(100% - 24px)}}
  @media(min-height:760px){.previa{padding-bottom:96px}}
</style>
</head>
<body>${corpo}</body></html>`;
}
