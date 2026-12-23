import { BotaoLink } from "@/components/via";

/** O endereço que não existe: diz isso e leva de volta ao começo. */
const NotFound = () => (
  <div data-identidade="via" className="grid min-h-screen place-items-center bg-[color:var(--via-branco)] p-6">
    <div className="grid justify-items-center gap-2 text-center">
      <h1 className="text-2xl font-semibold text-[color:var(--via-tinta)]">Esta página não existe.</h1>
      <p className="mb-4 text-[color:var(--via-tinta-2)]">O endereço pode ter mudado ou estar incompleto.</p>
      <BotaoLink to="/">Voltar ao início</BotaoLink>
    </div>
  </div>
);

export default NotFound;
