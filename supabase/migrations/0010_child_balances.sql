-- Etapa 3, B3: saldo por crianca.
--
-- A visao nao guarda saldo: soma o livro-razao na leitura. `security_invoker`
-- faz as politicas de `children` e `point_ledger` valerem para o chamador, entao
-- o responsavel ve a familia, a crianca ve o proprio saldo e outra familia nao
-- ve nada, sem politica propria na visao.
--
-- Crianca sem lancamento aparece com zero (left join), para a tela nao precisar
-- distinguir "sem saldo" de "sem linha". Lancamentos de responsavel tem
-- `profile_id` e `child_id` nulo, entao nunca entram na soma.

create view public.child_balances
with (security_invoker = true)
as
select
  c.family_id,
  c.id as child_id,
  coalesce(sum(l.amount), 0)::bigint as balance
from public.children c
left join public.point_ledger l on l.child_id = c.id
group by c.family_id, c.id;

comment on view public.child_balances is
  'Saldo por crianca = soma do point_ledger, sob a RLS do chamador (security_invoker); crianca sem lancamento aparece com zero.';

revoke all on table public.child_balances from public, anon, authenticated;
grant select on table public.child_balances to authenticated;
