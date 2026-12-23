import { Copy, X } from "lucide-react";
import { AvisoDaPrevia } from "@/components/AvisoDaPrevia";
import { BotaoIcone, Cartao, CartaoTopo, Estado } from "@/components/via";
import { copiarTexto } from "@/components/settings/api/copiar";
import { useConvites, type Convite } from "@/hooks/useTeamManagement";
import { linkDoConvite, prazoDoConvite } from "./convites";
import { papelDe, rotuloDoPapel } from "./papeis";

/** Os convites que ninguém usou ainda. Sem nenhum, a seção não aparece. */
export function ConvitesAbertos({ aoCancelar }: { aoCancelar: (convite: Convite) => void }) {
  const { data: convites } = useConvites();
  if (!convites?.length) return null;
  return (
    <Cartao recheio="compacto" ariaLabelledby="convites-titulo" data-testid="convites-abertos">
      <CartaoTopo nivel={3} id="convites-titulo" titulo="Convites enviados" apoio="Quem ainda não criou a conta." />
      <AvisoDaPrevia>Publique o app e copie o link pelo endereço publicado.</AvisoDaPrevia>
      <ul className="grid" aria-label="Convites enviados" data-via-mask>
        {convites.map((c) => {
          const prazo = prazoDoConvite(c.expira_em);
          const papel = rotuloDoPapel(papelDe({ role: c.papel, crm_role: c.crm_role }));
          return (
            <li
              key={c.id}
              className="flex items-center gap-3 border-t border-[color:var(--via-linha)] py-2 first:border-t-0"
              data-testid="convite-aberto"
            >
              <span className="grid min-w-0 flex-1">
                <span className="truncate">{c.email}</span>
                <span className="text-[length:var(--via-fs-apoio)] text-[color:var(--via-tinta-2)]">{papel}</span>
              </span>
              <Estado tom={prazo.vencido ? "atencao" : "neutro"} rotulo={prazo.texto} />
              {prazo.vencido ? null : (
                <BotaoIcone
                  rotulo={`Copiar o link de ${c.email}`}
                  variante="discreto"
                  tamanho="compacto"
                  icone={<Copy size={18} strokeWidth={1.5} />}
                  onClick={() => void copiarTexto(linkDoConvite(c.id), "Link copiado")}
                />
              )}
              <BotaoIcone
                rotulo={`Cancelar o convite de ${c.email}`}
                variante="discreto"
                tamanho="compacto"
                icone={<X size={18} strokeWidth={1.5} />}
                onClick={() => aoCancelar(c)}
              />
            </li>
          );
        })}
      </ul>
    </Cartao>
  );
}
