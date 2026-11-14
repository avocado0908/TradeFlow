-- Installation metadata stays separate from immutable invoice snapshots.
begin;
alter table public.jp_invoices add column if not exists installation_date date;
alter table public.jp_invoices add column if not exists installation_time time without time zone;

do $migration$
declare
  definition text;
  marker text := 'if importing then w.next_invoice:=';
  schedule_save text := $body$
   -- installation-calendar-v1: missing keys from older clients preserve schedules.
   if doc ? 'installation' then
    if doc->'installation'='null'::jsonb then
     update public.jp_invoices set installation_date=null,installation_time=null where workspace_id=wid and id=did;
    else
     if jsonb_typeof(doc->'installation') is distinct from 'object'
        or coalesce(doc->'installation'->>'date','') !~ '^\d{4}-\d{2}-\d{2}$'
        or coalesce(doc->'installation'->>'time','') !~ '^$|^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Invalid installation date or time';
     end if;
     update public.jp_invoices
       set installation_date=(doc->'installation'->>'date')::date,
           installation_time=nullif(doc->'installation'->>'time','')::time
       where workspace_id=wid and id=did;
    end if;
   end if;
   $body$;
begin
  select pg_get_functiondef('public.jp_save_workspace(jsonb,bigint,uuid,boolean)'::regprocedure) into definition;
  if position('installation-calendar-v1' in definition)=0 then
    if position(marker in definition)=0 then raise exception 'Cannot locate invoice save rule'; end if;
    execute replace(definition, marker, schedule_save || marker);
  end if;
  select pg_get_functiondef('public.jp_load_workspace()'::regprocedure) into definition;
  if position('installationScheduling' in definition)=0 then
    if position('''id'',i.id,''kind'',''invoice''' in definition)=0 then raise exception 'Cannot locate invoice load rule'; end if;
    definition:=replace(definition, '''id'',i.id,''kind'',''invoice''',
      '''id'',i.id,''kind'',''invoice'',''installation'',case when i.installation_date is null then null else jsonb_build_object(''date'',to_char(i.installation_date,''YYYY-MM-DD''),''time'',coalesce(to_char(i.installation_time,''HH24:MI''),'''')) end');
    definition:=replace(definition, 'return jsonb_build_object(''revision'',w.revision', 'return jsonb_build_object(''installationScheduling'',true,''revision'',w.revision');
    execute definition;
  end if;
end;
$migration$;
commit;
