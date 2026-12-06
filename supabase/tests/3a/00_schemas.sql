-- A4: os schemas `app` e `private` existem e estao fora do alcance dos papeis
-- da Data API. Roda dentro de uma transacao e termina em rollback.

begin;
select plan(6);

select has_schema('app', 'schema app existe');
select has_schema('private', 'schema private existe');

select ok(
  not has_schema_privilege('anon', 'app', 'USAGE'),
  'anon nao tem USAGE em app'
);
select ok(
  not has_schema_privilege('anon', 'private', 'USAGE'),
  'anon nao tem USAGE em private'
);
select ok(
  has_schema_privilege('authenticated', 'app', 'USAGE'),
  'authenticated tem USAGE em app'
);
select ok(
  not has_schema_privilege('authenticated', 'private', 'USAGE'),
  'authenticated nao tem USAGE em private'
);

select * from finish();
rollback;
