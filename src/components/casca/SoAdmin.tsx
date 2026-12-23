import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { podeAbrir, rotaDasConfiguracoes } from "@/components/settings/catalogo";
import { CabecalhoDaTela, Pagina } from "@/components/via";
import { useAuth } from "@/hooks/useAuth";
import { CANAL } from "@/lib/marca";

const TITULO = "Acesso restrito";
const TEXTO = "Só quem administra a conta abre esta parte das Configurações. Se precisar mudar algo aqui, fale com um admin.";

/**
 * A guarda de /settings/* (App.tsx). A rota de layout já passou pelo `ProtectedRoute`
 * (sessão, aprovação, setup), então aqui só o papel conta: quem administra (app_role) abre
 * tudo; quem é da equipe abre a entrada e o que o catálogo deixa para todos (o próprio
 * perfil, os próprios avisos e o próprio calendário). No resto, vê o aviso dentro da casca,
 * do tamanho do conteúdo (sem a altura da tela inteira, que sobrava como rolagem dentro do
 * `<main>`).
 */
export function SoAdmin({ children }: { children: ReactNode }) {
  const { role } = useAuth();
  const { pathname, search, hash } = useLocation();
  const rota = rotaDasConfiguracoes(pathname, search, hash);
  // Endereço antigo passa: a SettingsPage leva ao novo, e a guarda confere de novo.
  if (role === "admin" || rota.tipo !== "item" || podeAbrir(rota.item, false)) return <>{children}</>;
  // No Subido, o aviso tem o cabeçalho de toda tela.
  if (CANAL === "subido") {
    return (
      <div data-testid="acesso-restrito">
        <Pagina largura="leitura">
          <CabecalhoDaTela titulo={TITULO} />
          <p className="text-sm text-[var(--via-text-muted)]">{TEXTO}</p>
        </Pagina>
      </div>
    );
  }
  return (
    <div className="flex justify-center px-6 py-16" data-testid="acesso-restrito">
      <div className="max-w-md space-y-2 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
        <h1 className="text-2xl font-semibold">{TITULO}</h1>
        <p className="text-muted-foreground">{TEXTO}</p>
      </div>
    </div>
  );
}
