import { createRoot } from "react-dom/client";
import "./rn/tokens/rn.css";
import "./rn/styles/rn-base.css";
import "./rn/styles/rn-commerce.css";
import "./index.css";
import "./styles/jornada.css";
// Por último: o que é da marca vence as duas folhas de cima.
import "./styles/marca.css";
import "./styles/rn-crm.css";
import App from "./App.tsx";
import { instalarRenovacaoDeSessaoNasFunctions } from "./integrations/supabase/functionRetry401";
import { instalacao } from "./lib/instalacao";
import { CANAL } from "./lib/marca";
import { informarBackend } from "./lib/via";

// Diz à telemetria da Viver de IA qual é o backend desta cópia (só a URL). A cópia sem dono não conta.
if (CANAL === "via" && instalacao() === "normal") informarBackend();

// Antes do primeiro render: toda chamada de edge function com 401 tenta renovar
// a sessão e repetir uma vez, em vez de pedir para recarregar a página.
instalarRenovacaoDeSessaoNasFunctions();
createRoot(document.getElementById("root")!).render(<App />);
dispatchEvent(new Event("flowcrm:abriu"));

// Registro do service worker (PWA). Apenas em producao e de forma segura:
// nao quebra o boot do app se o registro falhar.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  const registrar = () =>
    navigator.serviceWorker.register("/sw.js").catch((err) => {
      console.warn("[pwa] falha ao registrar o service worker:", err);
    });
  // O app chega num arquivo proprio, e o "load" da pagina pode ja ter passado.
  if (document.readyState === "complete") registrar();
  else window.addEventListener("load", registrar, { once: true });
}
