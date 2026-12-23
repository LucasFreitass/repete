-- Backup do Repete. Cada linha é um registro do aparelho, guardado como veio.
-- A fonte principal é o aparelho, então o banco não interpreta o conteúdo.

create table public.registros (
  dono uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tabela text not null check (
    tabela in ('academias', 'treinos', 'trocas', 'sessoes', 'series', 'corpo', 'ajustes')
  ),
  id text not null check (length(id) between 1 and 200),
  dados jsonb not null check (jsonb_typeof(dados) = 'object'),
  atualizado_em timestamptz not null default now(),
  primary key (dono, tabela, id)
);

-- Só um aparelho envia por vez. Assim, um celular antigo não desfaz o novo.
create table public.aparelhos (
  dono uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  aparelho uuid not null,
  ultimo_envio timestamptz
);

alter table public.registros enable row level security;
alter table public.aparelhos enable row level security;

revoke all on public.registros, public.aparelhos from anon, authenticated;
grant select, insert, update, delete on public.registros, public.aparelhos to authenticated;

create policy "cada pessoa acessa só os seus registros" on public.registros
  for all to authenticated
  using ((select auth.uid()) = dono)
  with check ((select auth.uid()) = dono);

create policy "cada pessoa acessa só o seu aparelho" on public.aparelhos
  for all to authenticated
  using ((select auth.uid()) = dono)
  with check ((select auth.uid()) = dono);

-- Todas as funções usam as permissões de quem chama, então as regras acima valem.

create function public.situacao() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'aparelho', (select a.aparelho from public.aparelhos a where a.dono = (select auth.uid())),
    'registros', count(*),
    'treinos', count(*) filter (where r.tabela = 'sessoes'),
    'ultimoTreino', max(r.dados ->> 'data') filter (where r.tabela = 'sessoes')
  )
  from public.registros r
  where r.dono = (select auth.uid());
$$;

-- Passa o backup para este aparelho. Com p_recomecar, apaga o que havia antes.
create function public.ligar(p_aparelho uuid, p_recomecar boolean) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.aparelhos (aparelho) values (p_aparelho)
  on conflict (dono) do update set aparelho = excluded.aparelho, ultimo_envio = null;
  if p_recomecar then
    delete from public.registros where dono = (select auth.uid());
  end if;
end;
$$;

-- Grava um lote inteiro ou nada. Reenviar o mesmo lote não muda o resultado.
create function public.enviar(p_aparelho uuid, p_registros jsonb, p_apagados jsonb)
returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  update public.aparelhos set ultimo_envio = now()
  where dono = (select auth.uid()) and aparelho = p_aparelho;
  if not found then
    return false;
  end if;

  insert into public.registros (tabela, id, dados)
  select r ->> 'tabela', r ->> 'id', r -> 'dados'
  from jsonb_array_elements(p_registros) r
  on conflict (dono, tabela, id)
  do update set dados = excluded.dados, atualizado_em = now();

  delete from public.registros r
  using jsonb_array_elements(p_apagados) a
  where r.dono = (select auth.uid()) and r.tabela = a ->> 'tabela' and r.id = a ->> 'id';

  return true;
end;
$$;

-- Devolve tudo de uma vez, porque a leitura direta da tabela tem limite de linhas.
create function public.baixar() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(
    jsonb_agg(jsonb_build_object('tabela', r.tabela, 'id', r.id, 'dados', r.dados)),
    '[]'::jsonb
  )
  from public.registros r
  where r.dono = (select auth.uid());
$$;

revoke all on function
  public.situacao(),
  public.ligar(uuid, boolean),
  public.enviar(uuid, jsonb, jsonb),
  public.baixar()
from public, anon;

grant execute on function
  public.situacao(),
  public.ligar(uuid, boolean),
  public.enviar(uuid, jsonb, jsonb),
  public.baixar()
to authenticated;
