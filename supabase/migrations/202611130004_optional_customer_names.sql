-- Relax only the name requirement in the installed save function, preserving
-- payment corrections, permissions and all other transactional safeguards.
begin;
do $migration$
declare
  definition text;
begin
  select pg_get_functiondef('public.jp_save_workspace(jsonb,bigint,uuid,boolean)'::regprocedure)
    into definition;
  definition := replace(definition,
    'length(btrim(coalesce(customer->>''name'','''')))=0 or ', '');
  definition := replace(definition,
    'length(btrim(coalesce(d->''customer''->>''name'','''')))=0 or ', '');
  definition := replace(definition,
    'Customer name is required', 'Customer name must be at most 100 characters');
  execute definition;
end;
$migration$;
commit;
