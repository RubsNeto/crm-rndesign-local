import { useMemo, useState, type CSSProperties } from "react";
import { Building2, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Botao, CabecalhoDaTela, EstadoVazio, Pagina } from "@/components/via";
import { BuscaDaLista } from "@/components/listas/BuscaDaLista";
import { ErrorState } from "@/components/ErrorState";
import { CompaniesTable } from "@/components/companies/CompaniesTable";
import { CompanyDrawer } from "@/components/companies/CompanyDrawer";
import { CompanyFormDialog } from "@/components/companies/CompanyFormDialog";
import { ContactDrawer } from "@/components/contacts/ContactDrawer";
import { ContactFormDialog } from "@/components/contacts/ContactFormDialog";
import { useCompanies, type Company } from "@/hooks/useCompanies";
import { useDetalheNoEndereco } from "@/hooks/useDetalheNoEndereco";
import { useResultadoNaLista, type Salvo } from "@/hooks/useResultadoNaLista";
import type { Contact } from "@/hooks/useContacts";
import { textoDoErro } from "@/lib/erroNaTela";
import { textoDeBusca } from "@/lib/textoDeBusca";

/** "1 empresa", "12 empresas". */
function contagemDeEmpresas(n: number) {
  return n === 1 ? "1 empresa" : `${n.toLocaleString("pt-BR")} empresas`;
}

/** O aviso quando a empresa salva não aparece na lista com a busca de agora. */
function avisoDaEmpresa(registro: Company | null, salvo: Salvo) {
  if (!registro) return salvo.criado ? "Empresa criada." : "Empresa salva.";
  return salvo.criado
    ? "Empresa criada. Ela não aparece com o filtro de agora."
    : "Empresa salva. Ela saiu do filtro de agora.";
}

const chaveDaEmpresa = (c: Company) => c.id;

export default function CompaniesPage() {
  const { data: companies, isLoading, error, dataUpdatedAt } = useCompanies();

  const [search, setSearch] = useState("");
  // A empresa aberta mora no endereço (?empresa=<id>): o vínculo de uma tarefa abre direto nela.
  const { aberto: empresaAberta, abrir: abrirEmpresa, fechar: fecharEmpresa } = useDetalheNoEndereco("empresa");
  const [editing, setEditing] = useState<Company | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  // Um contato aberto a partir do drawer da empresa reusa o drawer de contatos.
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [contactFormOpen, setContactFormOpen] = useState(false);

  const filtered = useMemo(() => {
    const term = textoDeBusca(search.trim());
    if (!term) return companies ?? [];
    return (companies ?? []).filter((company) =>
      textoDeBusca([company.name, company.domain, company.industry].filter(Boolean).join(" ")).includes(term),
    );
  }, [companies, search]);

  // Depois de salvar: a linha brilha se aparece; se a busca a esconde, avisa.
  const { marcar, destaque } = useResultadoNaLista({
    todos: companies,
    versao: dataUpdatedAt,
    visiveis: filtered,
    chave: chaveDaEmpresa,
    avisoSeEscondido: avisoDaEmpresa,
  });

  const filtrado = search.trim() !== "";
  // Lista vazia sem busca: o estado vazio leva a ação principal e o "Nova empresa" do topo recua.
  const semEmpresas = !isLoading && (companies?.length ?? 0) === 0 && !filtrado;

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (company: Company) => {
    setEditing(company);
    setFormOpen(true);
    fecharEmpresa();
  };

  const openEditContact = (contact: Contact) => {
    setEditingContact(contact);
    setContactFormOpen(true);
    setSelectedContactId(null);
  };

  const vazio = (
    <EstadoVazio
      forma="tabela"
      icone={<Building2 size={20} strokeWidth={1.5} />}
      oQueFalta="Nenhuma empresa ainda"
      porQueImporta={
        filtrado
          ? "Mude a busca ou limpe para ver todas as empresas."
          : "Empresas juntam contatos e negócios. Crie a primeira para organizar a sua carteira."
      }
      acao={
        <Botao icone={<Plus size={18} strokeWidth={1.75} />} onClick={openCreate}>
          Nova empresa
        </Botao>
      }
      filtrado={
        filtrado
          ? {
              texto: "Nenhuma empresa com esta busca",
              aoLimpar: (
                <Botao variante="contorno" tamanho="compacto" onClick={() => setSearch("")}>
                  Limpar filtros
                </Botao>
              ),
            }
          : undefined
      }
    />
  );

  return (
    <AppShell>
      <Pagina>
        <CabecalhoDaTela
          titulo="Empresas"
          resumo={companies ? contagemDeEmpresas(companies.length) : undefined}
          acoes={
            <Botao
              variante={semEmpresas ? "contorno" : "principal"}
              icone={<Plus size={18} strokeWidth={1.75} />}
              onClick={openCreate}
              data-testid="company-new"
            >
              Nova empresa
            </Botao>
          }
        >
          <BuscaDaLista
            id="busca-empresas"
            rotulo="Buscar empresas"
            placeholder="Nome, domínio ou setor"
            valor={search}
            aoMudar={setSearch}
            testId="company-search"
          />
        </CabecalhoDaTela>

        {error && (
          <ErrorState
            title="Não foi possível carregar as empresas"
            message={
              <>
                {textoDoErro(error, "")} Recarregue a página; se
                persistir, avise um administrador.
              </>
            }
          />
        )}

        <div data-entrada style={{ "--via-ordem": 2 } as CSSProperties}>
          <CompaniesTable
            companies={filtered}
            isLoading={isLoading}
            vazio={vazio}
            onSelect={abrirEmpresa}
            onEdit={openEdit}
            destaque={destaque}
          />
        </div>
      </Pagina>

      <CompanyDrawer
        companyId={empresaAberta}
        onOpenChange={(open) => !open && fecharEmpresa()}
        onEdit={openEdit}
        onSelectContact={setSelectedContactId}
      />
      <CompanyFormDialog open={formOpen} onOpenChange={setFormOpen} company={editing} aoSalvar={marcar} />

      <ContactDrawer
        contactId={selectedContactId}
        onOpenChange={(open) => !open && setSelectedContactId(null)}
        onEdit={openEditContact}
      />
      <ContactFormDialog
        open={contactFormOpen}
        onOpenChange={setContactFormOpen}
        contact={editingContact}
      />
    </AppShell>
  );
}
