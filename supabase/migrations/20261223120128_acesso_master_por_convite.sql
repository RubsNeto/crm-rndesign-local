-- Protege a conta master também quando o cadastro é chamado diretamente pelo Auth.
create schema if not exists private;

create or replace function private.restringir_cadastro_crm()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.email is distinct from old.email and (
      lower(coalesce(old.email, '')) = 'admin@example.com'
      or lower(coalesce(new.email, '')) = 'admin@example.com'
    ) then
      raise exception 'O e-mail da conta master é fixo.' using errcode = '23514';
    end if;
    if old.email_confirmed_at is not null or new.email_confirmed_at is null then
      return new;
    end if;
  end if;

  if lower(coalesce(new.email, '')) = 'admin@example.com' then
    return new;
  end if;

  if exists (
    select 1
    from public.convites c
    join auth.users u on u.id = c.convidado_por
    where c.id::text = lower(trim(coalesce(new.raw_user_meta_data ->> 'convite', '')))
      and lower(c.email) = lower(new.email)
      and c.papel = 'member'
      and c.aceito_em is null
      and c.cancelado_em is null
      and c.expira_em > now()
      and lower(u.email) = 'admin@example.com'
      and u.email_confirmed_at is not null
  ) then
    return new;
  end if;

  raise exception 'Cadastro permitido somente por convite do administrador.' using errcode = '23514';
end;
$$;

revoke all on function private.restringir_cadastro_crm() from public, anon, authenticated;

drop trigger if exists restringir_cadastro_crm on auth.users;
create trigger restringir_cadastro_crm
before insert or update of email, email_confirmed_at on auth.users
for each row execute function private.restringir_cadastro_crm();

create or replace function private.proteger_papel_master()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'admin' and not exists (
    select 1 from auth.users u
    where u.id = new.user_id and lower(u.email) = 'admin@example.com'
  ) then
    raise exception 'O papel de administrador é reservado à conta master.' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.proteger_papel_master() from public, anon, authenticated;

drop trigger if exists proteger_papel_master on public.user_roles;
create trigger proteger_papel_master
before insert or update of role, user_id on public.user_roles
for each row execute function private.proteger_papel_master();

alter table public.convites
add constraint convite_sem_papel_master check (papel <> 'admin');

-- Se houver outra conta já confirmada, a instalação precisa ser revisada antes da restrição.
do $$
begin
  if exists (
    select 1 from public.user_roles r
    join auth.users u on u.id = r.user_id
    where r.role = 'admin' and lower(u.email) <> 'admin@example.com'
  ) then
    raise exception 'Existe outro administrador na instalação. Revise os usuários antes de aplicar a restrição.';
  end if;
end;
$$;

insert into public.project_config (key, value)
values ('require_account_approval', 'true')
on conflict (key) do update set value = excluded.value, updated_at = now();
