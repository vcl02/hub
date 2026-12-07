-- Histórico dos Desafios: desafios_temporada, desafios_desafio e desafios_dia entram no hub_historico (antes e depois de cada
-- linha), com a função de gatilho que a 00 criou (registrar_historico_hub), sem função nova. A chave no histórico é o id da
-- temporada ou do desafio e, nos dias, a data (a linha inteira, com o desafio_id, fica no antes e no depois).
-- Aplicar no DataGrip, depois da 00 daqui e da desafios/00. Rodar de novo não muda nada (os gatilhos são recriados).
-- Falha sozinha, sem mudar nada, se faltar alguma tabela ou a função.
-- Formato DataGrip: sem bloco anônimo, sem ponto e vírgula em comentário, tudo entre begin e commit.
begin;

select 'public.desafios_temporada'::regclass;
select 'public.desafios_desafio'::regclass;
select 'public.desafios_dia'::regclass;
select 'public.registrar_historico_hub()'::regprocedure;
drop trigger if exists hub_historico on public.desafios_temporada;
create trigger hub_historico after insert or update or delete on public.desafios_temporada for each row execute function public.registrar_historico_hub();
drop trigger if exists hub_historico on public.desafios_desafio;
create trigger hub_historico after insert or update or delete on public.desafios_desafio for each row execute function public.registrar_historico_hub();
drop trigger if exists hub_historico on public.desafios_dia;
create trigger hub_historico after insert or update or delete on public.desafios_dia for each row execute function public.registrar_historico_hub();

commit;
