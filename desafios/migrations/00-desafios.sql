-- Desafios: cada desafio é uma temporada (season) de duas fases, e os dias marcados de cada um. Aplicar no DataGrip, antes da 03
-- da raiz.
-- desafios_desafio: 1 linha por desafio. titulo, tipo (fazer algo novo ou parar algo), dias da fase estrita (padrão 30: um dia
-- fora quebra), manutencao (dias da fase de manutenção, padrão 30, contada em semanas de 7 dias), limite (vezes por semana na
-- manutenção, padrão 3: no mínimo, para fazer, e no máximo, para parar), inicio, desfecho (no fim: habito, que segue como
-- hábito fixo com a regra da manutenção, ou encerrado, nulo enquanto não escolhe), desfecho_em (o dia da escolha: o hábito
-- fixo conta a partir dele) e arquivado (escondido, sem apagar nada).
-- desafios_dia: 1 linha por desafio e dia marcado (data, marcada_em). Marca = o que aconteceu no dia: fiz (fazer) ou cedi
-- (parar). Dia sem linha = não fiz (fazer) ou aguentei (parar).
-- Sem chave estrangeira entre as duas (o porquê em desafios/docs/DECISOES.md): o app ignora marca de desafio que não existe.
-- Só a conta do Victor (mesmo padrão das tabelas do hub), anon sem acesso. Rodar de novo não muda nada.
-- Formato DataGrip: sem bloco anônimo, sem ponto e vírgula em comentário, tudo entre begin e commit.
begin;

create table if not exists public.desafios_desafio (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  titulo text not null check (btrim(titulo) <> '' and char_length(titulo) <= 80),
  tipo text not null default 'fazer' check (tipo in ('fazer', 'parar')),
  dias integer not null default 30 check (dias between 1 and 365),
  manutencao integer not null default 30 check (manutencao between 0 and 365),
  limite integer not null default 3 check (limite between 0 and 7),
  inicio date not null default current_date,
  desfecho text check (desfecho in ('habito', 'encerrado')),
  desfecho_em date,
  arquivado boolean not null default false,
  criada_em timestamptz not null default now(),
  editada_em timestamptz not null default now(),
  primary key (user_id, id)
);
comment on table public.desafios_desafio is 'Desafios: cada desafio (season): fase estrita sem intervalo e fase de manutenção com limite por semana.';

create table if not exists public.desafios_dia (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  desafio_id text not null check (desafio_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  data date not null,
  marcada_em timestamptz not null default now(),
  primary key (user_id, desafio_id, data)
);
comment on table public.desafios_dia is 'Desafios: dias marcados (fiz, para fazer, ou cedi, para parar), uma linha por desafio e dia.';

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
