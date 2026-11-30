-- Registro do que foi excluído de uma série pra sempre, pro Consolidar tudo não recriar.
-- chave = nome e categoria da série, sem espaço nas pontas e em minúsculas, as duas separadas por barra vertical (o app calcula).
-- fim falso = só aquela data foi excluída e o Consolidar tudo pula essa data.
-- fim verdadeiro = a série acabou naquela data e o Consolidar tudo não cria nada dela em diante.
-- Só o mantenedor lê e escreve, como em fin e fin_meta. Histórico em fin_historico.
-- Cria só a tabela nova, não altera nenhuma linha de fin. Sem a tabela o app segue como antes.
-- Aplicar depois da 27 e da 40. Rodar de novo não muda nada (tabela e policies se não existirem, gatilho recriado).
-- Formato DataGrip: sem bloco anônimo, sem ponto e vírgula em comentário, tudo entre begin e commit.
begin;

select 'public.fin_historico'::regclass;
select 'public.registrar_historico()'::regprocedure;

create table if not exists public.fin_serie_corte (
  id integer generated always as identity primary key,
  chave text not null check (btrim(chave) <> ''),
  data date not null,
  fim boolean not null default false,
  criado_em timestamptz not null default now(),
  unique (chave, data, fim)
);

comment on table public.fin_serie_corte is
  'Exclusões de séries pra sempre: fim falso pula a data, fim verdadeiro encerra a série naquela data. Lida pelo Consolidar tudo (ocorrenciasPraSempreQueFaltam).';

alter table public.fin_serie_corte enable row level security;
revoke all on table public.fin_serie_corte from anon;
grant select, insert, update, delete on table public.fin_serie_corte to authenticated;

drop policy if exists fin_serie_corte_leitura_somente_dono on public.fin_serie_corte;
create policy fin_serie_corte_leitura_somente_dono on public.fin_serie_corte for select to authenticated
  using ((select auth.uid()) = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'::uuid);

drop policy if exists fin_serie_corte_insercao_somente_dono on public.fin_serie_corte;
create policy fin_serie_corte_insercao_somente_dono on public.fin_serie_corte for insert to authenticated
  with check ((select auth.uid()) = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'::uuid);

drop policy if exists fin_serie_corte_atualizacao_somente_dono on public.fin_serie_corte;
create policy fin_serie_corte_atualizacao_somente_dono on public.fin_serie_corte for update to authenticated
  using ((select auth.uid()) = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'::uuid)
  with check ((select auth.uid()) = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'::uuid);

drop policy if exists fin_serie_corte_exclusao_somente_dono on public.fin_serie_corte;
create policy fin_serie_corte_exclusao_somente_dono on public.fin_serie_corte for delete to authenticated
  using ((select auth.uid()) = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'::uuid);

drop trigger if exists fin_serie_corte_historico on public.fin_serie_corte;
create trigger fin_serie_corte_historico
  after insert or update or delete on public.fin_serie_corte
  for each row execute function public.registrar_historico();

commit;
