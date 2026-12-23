import { toast } from "sonner";
import { Botao } from "@/components/via";
import type { Contact } from "@/hooks/useContacts";
import { useFicarComOContato } from "@/hooks/useListaDeContatos";
import { useMeuAlcance } from "@/hooks/useMeuAlcance";
import { textoDoErro } from "@/lib/erroNaTela";

/** O cliente que ainda não é de ninguém: um clique e ele passa a ser de quem clicou. */
export function FicarComOCliente({ contato }: { contato: Pick<Contact, "id" | "owner_id"> }) {
  const { eu, papel } = useMeuAlcance();
  const ficar = useFicarComOContato();
  // O administrador e o gerente escolhem a pessoa no "Editar"; o atalho é de quem atende.
  if (contato.owner_id || !eu || papel !== "vendedor") return null;

  const assumir = async () => {
    try {
      await ficar.mutateAsync({ contato: contato.id, eu });
      toast.success("Este cliente agora é seu.");
    } catch (error) {
      toast.error(textoDoErro(error, "Não foi possível ficar com o cliente. Tente de novo."));
    }
  };

  return (
    <Botao tamanho="compacto" onClick={() => void assumir()} carregando={ficar.isPending} data-testid="ficar-com-o-cliente">
      Assumir cliente
    </Botao>
  );
}
