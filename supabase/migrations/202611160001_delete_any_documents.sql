-- Delete any document status through an authenticated, revision-checked action.
-- Existing draft-only RPCs remain available to older clients.
begin;
create or replace function public.jp_delete_document(p_document_id text,p_kind text,p_expected_revision bigint,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 wid uuid; v_actor uuid:=(select auth.uid()); current_revision bigint; document_number text;
 v_fingerprint text:=md5('delete_document:'||p_kind||':'||p_document_id);
begin
 select workspace_id into wid from public.jp_staff where user_id=v_actor and active;
 if wid is null then raise exception 'Staff access required' using errcode='42501'; end if;
 if p_document_id is null or length(p_document_id) not between 1 and 100 or p_request_id is null or p_kind is null or p_kind not in ('invoice','quotation') then
  raise exception 'Document kind and request identity are required';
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
 if p_kind='invoice' then
  select number into document_number from public.jp_invoices where workspace_id=wid and id=p_document_id for update;
  if document_number is null then raise exception 'Invoice not found'; end if;
  -- A single statement also removes legacy payment reversals referencing each other.
  delete from public.jp_payments where workspace_id=wid and invoice_id=p_document_id;
  delete from public.jp_invoices where workspace_id=wid and id=p_document_id;
 else
  select number into document_number from public.jp_quotations where workspace_id=wid and id=p_document_id for update;
  if document_number is null then raise exception 'Quotation not found'; end if;
  update public.jp_invoices set source_quotation_id=null where workspace_id=wid and source_quotation_id=p_document_id;
  delete from public.jp_quotations where workspace_id=wid and id=p_document_id;
 end if;
 update public.jp_workspaces set revision=revision+1,updated_at=now() where id=wid;
 insert into jpglass_private.requests(workspace_id,request_id,actor,fingerprint) values(wid,p_request_id,v_actor,v_fingerprint);
 insert into public.jp_audit_logs(workspace_id,actor,request_id,action) values(wid,v_actor,p_request_id,p_kind||'_deleted:'||document_number||':'||p_document_id);
 return public.jp_load_workspace();
end;
$$;
revoke all on function public.jp_delete_document(text,text,bigint,uuid) from public,anon;
grant execute on function public.jp_delete_document(text,text,bigint,uuid) to authenticated;
commit;
