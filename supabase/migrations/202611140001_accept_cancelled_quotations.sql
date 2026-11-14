-- Allow a customer to proceed with a cancelled quotation without changing its
-- issued details or weakening cancelled-invoice restrictions.
begin;
do $migration$
declare
  definition text;
  original_rule text := 'old_status=''cancelled'' and status<>''cancelled''';
  updated_rule text := 'old_status=''cancelled'' and status<>''cancelled'' and not (kind=''quotation'' and status=''accepted'')';
begin
  select pg_get_functiondef('public.jp_save_workspace(jsonb,bigint,uuid,boolean)'::regprocedure)
    into definition;
  if position(updated_rule in definition) = 0 then
    if position(original_rule in definition) = 0 then
      raise exception 'Cannot locate the cancelled-document rule in jp_save_workspace';
    end if;
    execute replace(definition, original_rule, updated_rule);
  end if;
end;
$migration$;
commit;
