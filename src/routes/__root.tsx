import { createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import { CANAL, DA_MARCA, IMAGEM_DO_LINK, MARCA } from "../../supabase/functions/_shared/marca";

const TITULO = `Flow CRM | ${MARCA}`;
const DESCRICAO = `CRM ${DA_MARCA} para gestão de leads, negócios, atividades e automações.`;
// O servidor completa com o endereço do site (servidor/entrada.mjs).
const IMAGEM = "/previa-flow-crm.png";

// A prévia do Lovable às vezes entrega a página um instante antes dos arquivos dela. Este trecho vai
// no HTML porque o arquivo que falta pode ser o primeiro. Ele recarrega a página até quatro vezes e
// só então deixa o aviso. A contagem fica na aba, e sem ela não há repetição.
// "flowcrm:falta" vem de src/client.tsx, e "flowcrm:abriu" (src/main.tsx) zera a contagem. Das telas
// que chegam depois cuida src/lib/staleChunk.ts.
// O Lovable também põe scripts na prévia, e o app abre sem eles. Por isso o erro de um script só conta
// se for deste endereço e antes de o app abrir. Se o app abrir durante a espera, não há recarga.
const RECARREGA_SE_FALTAR = `(function () {
  var chave = "flowcrm:abertura", vai = false;
  function falta() {
    var aviso = document.querySelector("#root>p"), n = 4;
    if (vai || !aviso) return;
    try { var c = +sessionStorage.getItem(chave); sessionStorage.setItem(chave, c + 1); n = c } catch (_) {}
    vai = n < 4;
    if (vai) aviso.textContent = "Abrindo o Flow CRM…";
    aviso.removeAttribute("style");
    if (vai) setTimeout(function () {
      if (aviso.isConnected) location.reload(); else vai = false;
    }, 2000 * (n + 1));
  }
  addEventListener("flowcrm:falta", falta);
  addEventListener("flowcrm:abriu", function () {
    try { sessionStorage.removeItem(chave) } catch (_) {}
  });
  addEventListener("error", function (e) {
    var s = e.target;
    if (s && s.tagName === "SCRIPT" && s.type === "module" && s.src.indexOf(location.origin + "/") === 0) falta();
  }, true);
})()`;

const AVISO = `@keyframes flowcrm-demora{to{visibility:visible}}
#root>p{box-sizing:border-box;min-height:100vh;margin:0;padding:24px;display:flex;align-items:center;justify-content:center;text-align:center;font:15px/1.6 Geist,system-ui,sans-serif;color:#334155}`;

// Casca do documento, gerada só no servidor. O app entra por src/client.tsx, dentro do #root.
export const Route = createRootRoute({
  ssr: false,
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1.0" },
      { title: TITULO },
      { name: "description", content: DESCRICAO },
      { name: "author", content: MARCA },
      // A prévia do link (WhatsApp, LinkedIn, Slack, X).
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: MARCA },
      { property: "og:locale", content: "pt_BR" },
      { property: "og:title", content: TITULO },
      { property: "og:description", content: DESCRICAO },
      { property: "og:image", content: IMAGEM },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: IMAGEM_DO_LINK },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: TITULO },
      { name: "twitter:description", content: DESCRICAO },
      { name: "twitter:image", content: IMAGEM },
      { name: "twitter:image:alt", content: IMAGEM_DO_LINK },
      // PWA
      { name: "theme-color", content: "#0A1F3B" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "Flow CRM" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "" as const },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Geist:wght@100..900&family=Geist+Mono:wght@100..900&display=swap",
      },
      // O "?v=4" acompanha a versão do cache do sw.js: o navegador busca o ícone novo.
      { rel: "icon", type: "image/x-icon", href: "/favicon.ico?v=4" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png?v=4" },
    ],
    styles: [{ children: AVISO }],
    scripts: [{ children: RECARREGA_SE_FALTAR }],
  }),
  shellComponent: Documento,
});

// servidor/entrada.mjs troca data-instalacao antes de entregar o HTML. O aviso só aparece se
// src/client.tsx não rodar em 8 segundos ou se o app não carregar. O React o retira quando monta.
function Documento() {
  return (
    // O fundo vem antes do CSS e do app, para a tela não piscar.
    <html
      lang="pt-BR"
      style={{ background: "#ffffff" }}
      data-instalacao="bloqueado"
      data-vinculo={__FLOWCRM_VINCULO__}
      data-canal={CANAL}
    >
      <head>
        <HeadContent />
      </head>
      <body>
        <div id="root">
          <p style={{ visibility: "hidden", animation: "flowcrm-demora 0s 8s forwards" }}>
            Não conseguimos abrir o aplicativo. Aguarde alguns segundos e atualize esta página.
          </p>
        </div>
        <Scripts />
      </body>
    </html>
  );
}
