-- Desafios: as temporadas (seasons), os desafios e os dias cumpridos de cada desafio. Aplicar no DataGrip, antes da 03 da raiz.
-- desafios_temporada: 1 linha por temporada (titulo, dias, padrão 60, inicio, arquivada).
-- desafios_desafio: 1 linha por desafio (titulo, tipo fazer ou evitar, dias, padrão 30, inicio, temporada_id opcional, arquivado).
-- desafios_dia: 1 linha por dia cumprido de um desafio (desafio_id, data, marcada_em). Dia sem linha = não cumprido.
-- Sem chave estrangeira entre as três (o porquê em desafios/docs/DECISOES.md): o app ignora temporada ou desafio que não existe.
-- Só a conta do Victor (mesmo padrão das tabelas do hub), anon sem acesso. Rodar de novo não muda nada.
-- Formato DataGrip: sem bloco anônimo, sem ponto e vírgula em comentário, tudo entre begin e commit.
begin;

create table if not exists public.desafios_temporada (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  titulo text not null check (btrim(titulo) <> '' and char_length(titulo) <= 80),
  dias integer not null default 60 check (dias between 1 and 365),
  inicio date not null default current_date,
  arquivada boolean not null default false,
  criada_em timestamptz not null default now(),
  editada_em timestamptz not null default now(),
  primary key (user_id, id)
);
comment on table public.desafios_temporada is 'Desafios: temporadas (seasons) que agrupam desafios, com duração em dias.';

create table if not exists public.desafios_desafio (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  titulo text not null check (btrim(titulo) <> '' and char_length(titulo) <= 80),
  tipo text not null default 'fazer' check (tipo in ('fazer', 'evitar')),
  dias integer not null default 30 check (dias between 1 and 365),
  inicio date not null default current_date,
  temporada_id text check (temporada_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  arquivado boolean not null default false,
  criada_em timestamptz not null default now(),
  editada_em timestamptz not null default now(),
  primary key (user_id, id)
);
comment on table public.desafios_desafio is 'Desafios: cada desafio (fazer algo todo dia ou ficar sem algo), sem intervalo: um dia sem cumprir quebra.';

create table if not exists public.desafios_dia (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  desafio_id text not null check (desafio_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  data date not null,
  marcada_em timestamptz not null default now(),
  primary key (user_id, desafio_id, data)
);
comment on table public.desafios_dia is 'Desafios: dias cumpridos (fiz ou aguentei), uma linha por desafio e dia.';

alter table public.desafios_temporada enable row level security;
revoke all on public.desafios_temporada from anon;
grant select, insert, update, delete on public.desafios_temporada to authenticated;
drop policy if exists desafios_temporada_somente_dono on public.desafios_temporada;
create policy desafios_temporada_somente_dono on public.desafios_temporada for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists desafios_temporada_somente_victor on public.desafios_temporada;
create policy desafios_temporada_somente_victor on public.desafios_temporada as restrictive for all to authenticated
  using ((select auth.uid()) = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'::uuid)
  with check ((select auth.uid()) = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'::uuid);

alter table public.desafios_desafio enable row level security;
revoke all on public.desafios_desafio from anon;
grant select, insert, update, delete on public.desafios_desafio to authenticated;
drop policy if exists desafios_desafio_somente_dono on public.desafios_desafio;
create policy desafios_desafio_somente_dono on public.desafios_desafio for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists desafios_desafio_somente_victor on public.desafios_desafio;
create policy desafios_desafio_somente_victor on public.desafios_desafio as restrictive for all to authenticated
  using ((select auth.uid()) = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'::uuid)
  with check ((select auth.uid()) = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'::uuid);

alter table public.desafios_dia enable row level security;
revoke all on public.desafios_dia from anon;
grant select, insert, update, delete on public.desafios_dia to authenticated;
drop policy if exists desafios_dia_somente_dono on public.desafios_dia;
create policy desafios_dia_somente_dono on public.desafios_dia for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists desafios_dia_somente_victor on public.desafios_dia;
create policy desafios_dia_somente_victor on public.desafios_dia as restrictive for all to authenticated
  using ((select auth.uid()) = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'::uuid)
  with check ((select auth.uid()) = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'::uuid);

commit;
