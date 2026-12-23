import { Aviso } from "@/components/via";
import { EMAIL_MASTER } from "../../../supabase/functions/_shared/acesso-master";

export default function SecuritySettings() {
  return (
    <Aviso tom="info">
      O acesso master pertence a {EMAIL_MASTER}. Para adicionar uma pessoa à equipe, use {import.meta.env.VITE_FLOWCRM_SELF_HOSTED === "true" ? "Criar usuário" : "Convidar pessoa"}.
    </Aviso>
  );
}
