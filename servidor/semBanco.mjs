/**
 * O Lovable pode compilar a cópia antes de o banco dela existir (remixes de 15 e 16/09/2026). Esperar não
 * resolve o site publicado, e a página diz o que fazer. No editor, o banco chega e ela se recupera sozinha.
 */
export function semBanco() {
  return new Response(`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Sem banco de dados</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#fff;color:#334155;font:15px/1.6 system-ui,sans-serif}
  main{max-width:520px;padding:24px}
  h1{font-size:20px;font-weight:600;line-height:1.3;margin:0 0 12px;color:#0f172a}
  p{margin:0 0 12px}
</style>
</head>
<body><main>
<h1>Este projeto ainda não está ligado ao banco de dados</h1>
<p>Isso acontece logo depois de criar a cópia e não tem a ver com os seus dados. No editor do Lovable, aguarde: esta página abre sozinha quando o banco ficar pronto.</p>
<p>Se você já publicou o site, abra o projeto no editor e clique em <strong lang="en">Publish</strong> outra vez.</p>
</main></body></html>`, {
    status: 503,
    headers: {
      "cache-control": "private, no-store",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
      "content-type": "text/html; charset=utf-8",
      "referrer-policy": "no-referrer",
      "refresh": "5",
      "retry-after": "5",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
