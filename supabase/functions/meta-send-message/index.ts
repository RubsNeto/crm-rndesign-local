// O que a equipe escreve na conversa (ver _shared/envioDaTela.ts).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { servir } from "../_shared/distribuicao.ts";
import { enviarDaTela } from "../_shared/envioDaTela.ts";

servir((req) =>
  enviarDaTela(req, () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!))
);
