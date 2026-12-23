import { toast } from "sonner";
import { Cartao, CartaoTopo, Esqueleto, Opcoes, type OpcaoComDica } from "@/components/via";
import { useUpdateOrganization } from "@/hooks/useSetup";
import { useRegrasDaEquipe, type CarteiraDosVendedores, type DistribuicaoDeLeads } from "@/hooks/useRegrasDaEquipe";
import { textoDoErro } from "@/lib/erroNaTela";

const CARTEIRA: readonly OpcaoComDica<CarteiraDosVendedores>[] = [
  { valor: "propria", rotulo: "Os clientes dele", dica: "Contatos, negócios e conversas de um vendedor não aparecem para o outro." },
  { valor: "todos", rotulo: "Os clientes de toda a empresa", dica: "Todo mundo vê tudo. Bom para equipe pequena que atende junto." },
];

const distribuicoes = (todosVeem: boolean): readonly OpcaoComDica<DistribuicaoDeLeads>[] => [
  { valor: "fila", rotulo: "Espera na fila", dica: "Todos veem, e fica com quem assumir primeiro." },
  { valor: "rodizio", rotulo: "Vai para um vendedor, em rodízio", dica: "Um de cada vez, respeitando os canais de cada pessoa." },
  {
    valor: "gestor",
    rotulo: "O gerente distribui",
    dica: todosVeem
      ? "Fica sem responsável até alguém escolher."
      : "Só administrador, diretor e gerente veem, até escolherem um responsável.",
  },
];

/**
 * Usuários › Regras da equipe: o que cada vendedor vê e para onde vai o cliente novo.
 * Grava ao escolher; quem aplica é o banco, em toda tela e em todo canal.
 */
export function RegrasDaEquipe() {
  const { carteira, distribuicao, carregando } = useRegrasDaEquipe();
  const salvar = useUpdateOrganization();

  const gravar = (patch: Parameters<typeof salvar.mutate>[0]) =>
    salvar.mutate(patch, {
      onError: (e) => toast.error(textoDoErro(e, "Não foi possível salvar. Tente de novo.")),
    });
  // A escolha aparece marcada na hora; se o servidor recusar, volta sozinha.
  const pendente = salvar.isPending ? salvar.variables : undefined;
  const veem = (pendente?.carteira_dos_vendedores as CarteiraDosVendedores | undefined) ?? carteira;

  return (
    <Cartao ariaLabelledby="regras-equipe-titulo" data-testid="regras-da-equipe">
      <CartaoTopo
        nivel={2}
        id="regras-equipe-titulo"
        titulo="Regras da equipe"
        apoio="Administrador e diretor veem todos os clientes. O gerente vê os do time dele."
      />
      {carregando ? (
        <Esqueleto forma="bloco" altura={220} raio="item" rotulo="Carregando as regras da equipe" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="grid content-start gap-2">
            <h3 id="regra-carteira" className="text-sm font-medium text-[color:var(--via-tinta)]">O que cada vendedor vê</h3>
            <Opcoes
              rotuladoPor="regra-carteira"
              opcoes={CARTEIRA}
              valor={veem}
              aoMudar={(v) => gravar({ carteira_dos_vendedores: v })}
            />
          </div>
          <div className="grid content-start gap-2">
            <h3 id="regra-distribuicao" className="text-sm font-medium text-[color:var(--via-tinta)]">Cliente novo sem responsável</h3>
            <Opcoes
              rotuladoPor="regra-distribuicao"
              opcoes={distribuicoes(veem === "todos")}
              valor={(pendente?.distribuicao_leads as DistribuicaoDeLeads | undefined) ?? distribuicao}
              aoMudar={(v) => gravar({ distribuicao_leads: v })}
            />
          </div>
        </div>
      )}
    </Cartao>
  );
}
