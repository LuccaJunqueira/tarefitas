-- Bootstrap local de teste: pgTAP nao entra em migration de producao.
-- O `supabase test db` da CLI 3.4.0 ja instala a extensao no banco de teste;
-- este arquivo confirma a disponibilidade e serve de smoke test. O teste em si
-- termina em rollback e nao altera dados.

create extension if not exists pgtap;

begin;
select plan(1);
select pass('pgTAP disponivel no stack local');
select * from finish();
rollback;
