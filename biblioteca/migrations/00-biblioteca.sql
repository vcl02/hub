-- Biblioteca de Conhecimento. Primeira migration do app, reaplicável no DataGrip.
-- Antes, crie uma única vez o login dedicado, sem senha, no projeto correto:
-- create role knowledge_worker login noinherit nobypassrls
-- Defina a senha em privado com a meta-instrução \password knowledge_worker no psql.
-- Sem histórico de transcrições, para não manter cópias após uma exclusão.
begin;

select 'knowledge_worker'::regrole;
grant usage on schema public to knowledge_worker;

create table if not exists public.knowledge_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  description text
);

create table if not exists public.knowledge_contents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid references public.knowledge_categories(id) on delete set null,
  source text not null,
  external_id text not null check (btrim(external_id) <> ''),
  original_url text not null,
  content_type text not null default 'video',
  title text,
  summary text,
  transcription text,
  keywords text[] not null default '{}',
  ai_provider text,
  ai_model text,
  status text not null default 'pending' check (status in ('pending', 'processing', 'completed', 'failed')),
  error_message text,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  updated_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0),
  search tsvector generated always as (
    to_tsvector('portuguese'::regconfig, coalesce(title, '') || ' ' || coalesce(summary, '') || ' ' || coalesce(transcription, ''))
  ) stored,
  unique (user_id, source, external_id)
);

create index if not exists knowledge_contents_received on public.knowledge_contents (user_id, created_at desc, id desc);
create index if not exists knowledge_contents_category on public.knowledge_contents (category_id);
create index if not exists knowledge_contents_queue on public.knowledge_contents (status, updated_at) where status in ('pending', 'processing');
create index if not exists knowledge_contents_search on public.knowledge_contents using gin (search);

alter table public.knowledge_contents enable row level security;
alter table public.knowledge_categories enable row level security;
revoke all on public.knowledge_contents, public.knowledge_categories from public, anon, authenticated, knowledge_worker;
grant select on public.knowledge_categories to authenticated, knowledge_worker;
grant select, delete on public.knowledge_contents to authenticated;
grant select, insert, update on public.knowledge_contents to knowledge_worker;

drop policy if exists somente_dono on public.knowledge_contents;
create policy somente_dono on public.knowledge_contents for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists somente_victor on public.knowledge_contents;
create policy somente_victor on public.knowledge_contents as restrictive for all to authenticated
  using ((select auth.uid()) = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'::uuid);

drop policy if exists somente_dono on public.knowledge_categories;
create policy somente_dono on public.knowledge_categories for select to authenticated
  using ((select auth.uid()) = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'::uuid);

drop policy if exists worker_categories on public.knowledge_categories;
create policy worker_categories on public.knowledge_categories for select to knowledge_worker using (true);
drop policy if exists worker_contents on public.knowledge_contents;
create policy worker_contents on public.knowledge_contents for all to knowledge_worker
  using (user_id = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'::uuid)
  with check (user_id = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'::uuid);

insert into public.knowledge_categories (name)
select name from (values ('Receitas'), ('Treinos'), ('Lugares'), ('Estudos'), ('Tecnologia'),
  ('Finanças'), ('Desenvolvimento Pessoal'), ('Outros')) as defaults(name)
where not exists (select 1 from public.knowledge_categories)
on conflict (name) do nothing;

commit;
