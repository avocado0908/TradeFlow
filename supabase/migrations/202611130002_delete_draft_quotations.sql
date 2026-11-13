-- Independent of payment-correction migrations. Apply after the original shared-workspace migration.
begin;
create or replace function public.jp_delete_draft_quotation(p_document_id text,p_expected_revision bigint,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 wid uuid; v_actor uuid:=(select auth.uid()); current_revision bigint;
 draft public.jp_quotations%rowtype;
 v_fingerprint text:=md5('delete_draft_quotation:'||p_document_id);
begin
 select workspace_id into wid from public.jp_staff where user_id=v_actor and active;
 if wid is null then raise exception 'Staff access required' using errcode='42501'; end if;
 if p_document_id is null or length(p_document_id) not between 1 and 100 or p_request_id is null then
  raise exception 'Document and request identity are required';
 end if;
 select revision into current_revision from public.jp_workspaces where id=wid for update;
 if exists(select 1 from jpglass_private.requests where workspace_id=wid and request_id=p_request_id) then
  if not exists(select 1 from jpglass_private.requests r where r.workspace_id=wid and r.request_id=p_request_id and r.actor=v_actor and r.fingerprint=v_fingerprint) then
   raise exception 'Request ID already used';
  end if;
  return public.jp_load_workspace();
 end if;
 if p_expected_revision is null or p_expected_revision<0 then raise exception 'Expected revision is required'; end if;
 if current_revision<>p_expected_revision then
  raise exception 'Workspace changed on another device. Refresh and try again.' using errcode='40001';
 end if;
 select * into draft from public.jp_quotations where workspace_id=wid and id=p_document_id for update;
 if draft.id is null or draft.status<>'draft' then raise exception 'Only draft quotations can be deleted'; end if;
 if exists(select 1 from public.jp_invoices where workspace_id=wid and source_quotation_id=p_document_id) then
  raise exception 'A quotation linked to an invoice cannot be deleted';
 end if;
 delete from public.jp_quotations where workspace_id=wid and id=p_document_id and status='draft';
 update public.jp_workspaces set revision=revision+1,updated_at=now() where id=wid;
 insert into jpglass_private.requests(workspace_id,request_id,actor,fingerprint) values(wid,p_request_id,v_actor,v_fingerprint);
 insert into public.jp_audit_logs(workspace_id,actor,request_id,action)
  values(wid,v_actor,p_request_id,'draft_quotation_deleted:'||draft.number||':'||draft.id);
 return public.jp_load_workspace();
end;
$$;
revoke all on function public.jp_delete_draft_quotation(text,bigint,uuid) from public,anon;
grant execute on function public.jp_delete_draft_quotation(text,bigint,uuid) to authenticated;
commit;
