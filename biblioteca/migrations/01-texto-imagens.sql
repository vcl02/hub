-- Biblioteca de Conhecimento. Texto de fotos e carrosséis na busca existente.
-- Aplicar no DataGrip, PostgreSQL 17 ou superior, após 00-biblioteca.sql.
-- Reaplicável. A nova expressão recalcula a busca e reconstrói o índice GIN.
begin;

alter table public.knowledge_contents add column if not exists extracted_text text;

alter table public.knowledge_contents alter column search set expression as (
  to_tsvector('portuguese'::regconfig,
    coalesce(title, '') || ' ' || coalesce(summary, '') || ' ' ||
    coalesce(transcription, '') || ' ' || coalesce(extracted_text, ''))
);

commit;
