begin;
-- Set a mistaken payment to zero while retaining its original amount and correction timestamp.
-- Apply after 202611110001_shared_workspace.sql in Supabase SQL Editor, or use supabase db push.
alter table public.jp_payments add column if not exists original_amount_cents bigint;
alter table public.jp_payments add column if not exists undone_at timestamptz;
alter table public.jp_payments drop constraint if exists jp_payments_amount_cents_check;
alter table public.jp_payments drop constraint if exists jp_payments_amount_state_check;
alter table public.jp_payments add constraint jp_payments_amount_state_check check (
 amount_cents between 0 and 9007199254740991 and (
  (amount_cents>0 and original_amount_cents is null and undone_at is null) or
  (amount_cents=0 and original_amount_cents is not null and original_amount_cents between 1 and 9007199254740991 and undone_at is not null)
 )
);
alter table public.jp_payments add column if not exists reverses_payment_id text;
do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.jp_payments'::regclass and conname='jp_payment_reversal_target') then
  alter table public.jp_payments add constraint jp_payment_reversal_target
   foreign key(workspace_id,reverses_payment_id) references public.jp_payments(workspace_id,id);
 end if;
end $$;
create unique index if not exists jp_payment_single_reversal on public.jp_payments(workspace_id,reverses_payment_id)
 where reverses_payment_id is not null;

create or replace function public.jp_load_workspace() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare wid uuid; r text; w public.jp_workspaces%rowtype; docs jsonb;
begin
 select workspace_id,role into wid,r from public.jp_staff where user_id=(select auth.uid()) and active;
 if wid is null then raise exception 'Your account has not been enrolled as workspace staff' using errcode='42501'; end if;
 select * into w from public.jp_workspaces where id=wid;
 select coalesce(jsonb_agg(doc order by created_at desc,id),'[]'::jsonb) into docs from (
  select q.id,q.created_at,jsonb_build_object('id',q.id,'kind','quotation','status',q.status,'data',q.data,'business',q.business,'payments','[]'::jsonb,'createdAt',q.created_at) doc from public.jp_quotations q where q.workspace_id=wid
  union all
  select i.id,i.created_at,jsonb_build_object('id',i.id,'kind','invoice','status',i.status,'data',i.data||jsonb_build_object('amountPaidCents',coalesce((select sum(case when reverses_payment_id is null then amount_cents else -amount_cents end) from public.jp_payments where workspace_id=wid and invoice_id=i.id),0)),'business',i.business,'payments',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'date',p.payment_date,'amountCents',p.amount_cents,'reference',p.reference)||case when p.reverses_payment_id is null then '{}'::jsonb else jsonb_build_object('reversesPaymentId',p.reverses_payment_id) end||case when p.original_amount_cents is null then '{}'::jsonb else jsonb_build_object('originalAmountCents',p.original_amount_cents,'undoneAt',p.undone_at) end order by p.created_at,p.id) from public.jp_payments p where p.workspace_id=wid and p.invoice_id=i.id),'[]'::jsonb),'createdAt',i.created_at)||case when i.source_quotation_id is null then '{}'::jsonb else jsonb_build_object('sourceQuotationId',i.source_quotation_id) end from public.jp_invoices i where i.workspace_id=wid
 ) records;
 return jsonb_build_object('revision',w.revision,'role',r,'capabilities',jsonb_build_object('undoPayments',true,'undoPaymentToZero',true),'workspace',jsonb_build_object('version',1,'demo',false,'business',w.business,'catalog',w.catalog,'documents',docs,'customers',coalesce((select jsonb_agg(payload order by updated_at desc,id) from public.jp_customers where workspace_id=wid),'[]'::jsonb),'counters',jsonb_build_object('invoice',w.next_invoice,'quotation',w.next_quotation)));
end;
$$;

create or replace function public.jp_save_workspace(p_state jsonb,p_expected_revision bigint,p_request_id uuid,p_import boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 wid uuid; v_actor uuid:=(select auth.uid()); member text; w public.jp_workspaces%rowtype;
 doc jsonb; customer jsonb; item jsonb; payment jsonb; existing jsonb; existing_payment public.jp_payments%rowtype; original_payment public.jp_payments%rowtype; reversal_id text;
 did text; kind text; status text; old_status text; num text; d jsonb; totals jsonb; snapshot jsonb; source_id text;
 old_data jsonb; old_business jsonb; created timestamptz; paid bigint; amount numeric; importing boolean;
begin
 select workspace_id,role into wid,member from public.jp_staff where user_id=v_actor and active;
 if wid is null then raise exception 'Staff access required' using errcode='42501'; end if;
 select * into w from public.jp_workspaces where id=wid for update;
 if exists(select 1 from jpglass_private.requests where workspace_id=wid and request_id=p_request_id) then
  if not exists(select 1 from jpglass_private.requests where workspace_id=wid and request_id=p_request_id and requests.actor=v_actor and fingerprint=md5(p_state::text||p_import::text)) then raise exception 'Request ID already used'; end if;
  return public.jp_load_workspace();
 end if;
 if p_expected_revision is null or p_expected_revision<0 then raise exception 'Expected revision is required';end if;
 if w.revision<>p_expected_revision then raise exception 'Workspace changed on another device. Refresh and try again.' using errcode='40001'; end if;
 if p_import is null or p_request_id is null then raise exception 'Request identity is required'; end if;
 importing:=p_import;
 if importing and (member<>'admin' or exists(select 1 from public.jp_customers where workspace_id=wid) or exists(select 1 from public.jp_invoices where workspace_id=wid) or exists(select 1 from public.jp_quotations where workspace_id=wid)) then raise exception 'An admin can import only into an empty cloud workspace'; end if;
 if jsonb_typeof(p_state->'customers') is distinct from 'array' or jsonb_typeof(p_state->'documents') is distinct from 'array' or jsonb_typeof(p_state->'business') is distinct from 'object' or jsonb_typeof(p_state->'catalog') is distinct from 'array' then raise exception 'Invalid workspace data'; end if;
 if length(p_state::text)>10000000 then raise exception 'Workspace is too large for one save'; end if;
 if coalesce(p_state->>'demo','true')<>'false' then raise exception 'Cloud data must be explicitly saved as business records'; end if;
 if member<>'admin' and (p_state->'business'<>w.business or p_state->'catalog'<>w.catalog) then raise exception 'Only admins can update business settings and catalogue' using errcode='42501'; end if;
 if jsonb_array_length(p_state->'customers')<>(select count(distinct value->>'id') from jsonb_array_elements(p_state->'customers')) or jsonb_array_length(p_state->'documents')<>(select count(distinct value->>'id') from jsonb_array_elements(p_state->'documents')) then raise exception 'Duplicate or missing record IDs'; end if;
 if exists(select 1 from public.jp_customers c where c.workspace_id=wid and not exists(select 1 from jsonb_array_elements(p_state->'customers') x where x->>'id'=c.id)) or exists(select 1 from public.jp_invoices i where i.workspace_id=wid and not exists(select 1 from jsonb_array_elements(p_state->'documents') x where x->>'id'=i.id and x->>'kind'='invoice')) or exists(select 1 from public.jp_quotations q where q.workspace_id=wid and not exists(select 1 from jsonb_array_elements(p_state->'documents') x where x->>'id'=q.id and x->>'kind'='quotation')) then raise exception 'Cloud records cannot be removed by replacing the workspace'; end if;
 if length(btrim(coalesce(p_state->'business'->>'companyName','')))=0 or length(p_state->'business'->>'companyName')>120 then raise exception 'Invalid business name'; end if;
 update public.jp_workspaces set business=p_state->'business',catalog=p_state->'catalog' where id=wid;
 for customer in select value from jsonb_array_elements(p_state->'customers') loop
  if length(btrim(coalesce(customer->>'name','')))=0 or length(customer->>'name')>100 or length(coalesce(customer->>'email',''))>150 or length(coalesce(customer->>'phone',''))>40 or length(coalesce(customer->>'notes',''))>2000 then raise exception 'Invalid customer details'; end if;
  insert into public.jp_customers(workspace_id,id,payload) values(wid,customer->>'id',customer)
  on conflict(workspace_id,id) do update set payload=excluded.payload,updated_at=now() where jp_customers.payload is distinct from excluded.payload;
 end loop;
 -- Process quotations before linked invoices, independent of client array order.
 for doc in select value from jsonb_array_elements(p_state->'documents') order by case when value->>'kind'='quotation' then 0 else 1 end loop
  did:=doc->>'id';kind:=doc->>'kind';status:=doc->>'status';d:=doc->'data';
  if kind is null or kind not in ('invoice','quotation') or jsonb_typeof(d) is distinct from 'object' then raise exception 'Invalid document'; end if;
  if kind='invoice' and exists(select 1 from public.jp_quotations where workspace_id=wid and id=did) or kind='quotation' and exists(select 1 from public.jp_invoices where workspace_id=wid and id=did) then raise exception 'Record kind cannot change'; end if;
  old_status:=null;old_data:=null;old_business:=null;source_id:=null;
  if kind='invoice' then
   select i.status,i.data,i.business,i.number,i.source_quotation_id into old_status,old_data,old_business,num,source_id from public.jp_invoices i where workspace_id=wid and id=did;
  else
   select q.status,q.data,q.business,q.number into old_status,old_data,old_business,num from public.jp_quotations q where workspace_id=wid and id=did;
  end if;
  if old_status is null then
   if status<>'draft' and not importing then raise exception 'New documents must start as drafts'; end if;
   if importing then
    num:=d->>'number';
    if num is null or num !~ (case when kind='invoice' then '^INV-[0-9]+$' else '^QUO-[0-9]+$' end) or length(num)>40 then raise exception 'Imported document number must use INV- or QUO- followed by digits'; end if;
   elsif kind='invoice' then num:='INV-'||lpad(w.next_invoice::text,greatest(4,length(w.next_invoice::text)), '0');w.next_invoice:=w.next_invoice+1;
   else num:='QUO-'||lpad(w.next_quotation::text,greatest(4,length(w.next_quotation::text)),'0');w.next_quotation:=w.next_quotation+1;
   end if;
   snapshot:=case when importing then doc->'business' else p_state->'business' end;
   if jsonb_typeof(snapshot) is distinct from 'object' then raise exception 'Business snapshot is required'; end if;
   created:=case when importing then (doc->>'createdAt')::timestamptz else now() end;
   if created is null then raise exception 'Document creation date is required'; end if;
  else
   snapshot:=case when old_status='draft' then p_state->'business' else old_business end;
   if old_status<>'draft' and ((d-'amountPaidCents')<>(old_data-'amountPaidCents') or doc->'business'<>old_business) then raise exception 'Issued document details cannot be changed'; end if;
   if old_status='cancelled' and status<>'cancelled' or old_status in ('sent','accepted','rejected') and status='draft' or old_status='draft' and status not in ('draft','sent','cancelled') or old_status in ('accepted','rejected') and status not in (old_status,'cancelled') then raise exception 'Invalid document status transition'; end if;
   if kind='invoice' and coalesce(doc->>'sourceQuotationId','')<>coalesce(source_id,'') then raise exception 'Source quotation cannot be changed'; end if;
  end if;
  if length(btrim(coalesce(d->'customer'->>'name','')))=0 or length(d->'customer'->>'name')>100 then raise exception 'Customer name is required'; end if;
  if coalesce(d->>'date','')!~'^\d{4}-\d{2}-\d{2}$' then raise exception 'Invalid document date'; end if;
  perform (d->>'date')::date;
  if coalesce(d->>'dueDate','')<>'' then perform (d->>'dueDate')::date;if (d->>'dueDate')::date<(d->>'date')::date then raise exception 'Due date must follow issue date'; end if;end if;
  if coalesce(d->>'validUntil','')<>'' then perform (d->>'validUntil')::date; end if;
  totals:=jpglass_private.totals(d);
  d:=jsonb_set(jsonb_set(d,'{number}',to_jsonb(num)),'{savedTotals}',totals)-'amountPaidCents';
  if kind='quotation' then
   if jsonb_typeof(doc->'payments') is distinct from 'array' or jsonb_array_length(doc->'payments')<>0 then raise exception 'Quotations cannot receive payments'; end if;
   insert into public.jp_quotations(workspace_id,id,number,status,data,business,created_at,created_by) values(wid,did,num,status,d,snapshot,coalesce(created,now()),v_actor)
   on conflict(workspace_id,id) do update set status=excluded.status,data=excluded.data,business=excluded.business;
   if importing then w.next_quotation:=greatest(w.next_quotation,substring(num from 5)::bigint+1);end if;
  else
   if old_status is null then
    source_id:=doc->>'sourceQuotationId';
    if source_id is not null and not exists(select 1 from public.jp_quotations where workspace_id=wid and id=source_id and jp_quotations.status='accepted') then raise exception 'Accept the source quotation before conversion'; end if;
   end if;
   if status='cancelled' and exists(select 1 from public.jp_payments where workspace_id=wid and invoice_id=did) then raise exception 'An invoice with payments cannot be cancelled'; end if;
   insert into public.jp_invoices(workspace_id,id,number,status,data,business,source_quotation_id,created_at,created_by) values(wid,did,num,status,d,snapshot,source_id,coalesce(created,now()),v_actor)
   on conflict(workspace_id,id) do update set status=excluded.status,data=excluded.data,business=excluded.business;
   if importing then w.next_invoice:=greatest(w.next_invoice,substring(num from 5)::bigint+1);end if;
   if jsonb_typeof(doc->'payments') is distinct from 'array' then raise exception 'Invalid payment history'; end if;
   if jsonb_array_length(doc->'payments')<>(select count(distinct value->>'id') from jsonb_array_elements(doc->'payments')) then raise exception 'Duplicate payment IDs'; end if;
   if exists(select 1 from public.jp_payments p where p.workspace_id=wid and p.invoice_id=did and not exists(select 1 from jsonb_array_elements(doc->'payments') x where x->>'id'=p.id)) then raise exception 'Payment history cannot be removed';end if;
   for payment in select value from jsonb_array_elements(doc->'payments') order by case when value->>'reversesPaymentId' is null then 0 else 1 end loop
    reversal_id:=payment->>'reversesPaymentId';
    select * into existing_payment from public.jp_payments where workspace_id=wid and id=payment->>'id';
    if existing_payment.id is not null then
     if existing_payment.invoice_id<>did or existing_payment.payment_date<>(payment->>'date')::date or existing_payment.reference<>coalesce(payment->>'reference','') or existing_payment.reverses_payment_id is distinct from reversal_id then raise exception 'Recorded payments cannot be edited'; end if;
     if existing_payment.amount_cents=(payment->>'amountCents')::numeric
        and existing_payment.original_amount_cents is not distinct from (payment->>'originalAmountCents')::bigint
        and existing_payment.undone_at is not distinct from (payment->>'undoneAt')::timestamptz then
      null;
     elsif status='sent' and existing_payment.amount_cents>0 and existing_payment.reverses_payment_id is null
        and jsonb_typeof(payment->'amountCents')='number' and (payment->>'amountCents')::numeric=0
        and (payment->>'originalAmountCents')::numeric=existing_payment.amount_cents
        and nullif(payment->>'undoneAt','') is not null then
      if exists(select 1 from public.jp_payments where workspace_id=wid and reverses_payment_id=existing_payment.id) then raise exception 'This payment has already been undone'; end if;
      update public.jp_payments set original_amount_cents=amount_cents,amount_cents=0,undone_at=clock_timestamp()
       where workspace_id=wid and id=existing_payment.id;
      insert into public.jp_audit_logs(workspace_id,actor,request_id,action) values(wid,v_actor,p_request_id,'invoice_payment_zeroed');
     else
      raise exception 'Recorded payments cannot be edited except to undo them to zero with their original amount preserved';
     end if;
    else
     if status not in ('sent') or jsonb_typeof(payment->'amountCents') is distinct from 'number' then raise exception 'Only issued invoices can receive payments'; end if;
     amount:=(payment->>'amountCents')::numeric;
     if amount<0 or trunc(amount)<>amount or amount>9007199254740991 then raise exception 'Invalid payment amount'; end if;
     if amount=0 and not (importing and reversal_id is null and (payment->>'originalAmountCents')::numeric between 1 and 9007199254740991 and nullif(payment->>'undoneAt','') is not null) then raise exception 'New payments must be positive'; end if;
     if amount>0 and (payment->>'originalAmountCents' is not null or payment->>'undoneAt' is not null) then raise exception 'Invalid correction metadata'; end if;
     if coalesce(payment->>'date','')!~'^\d{4}-\d{2}-\d{2}$' or (payment->>'date')::date>(now() at time zone 'Pacific/Auckland')::date then raise exception 'Invalid payment date';end if;
     if reversal_id is not null then
      select * into original_payment from public.jp_payments where workspace_id=wid and id=reversal_id;
      if original_payment.id is null or original_payment.invoice_id<>did or original_payment.reverses_payment_id is not null or original_payment.amount_cents<>amount then
       raise exception 'A reversal must match an original payment on this invoice';
      end if;
      if exists(select 1 from public.jp_payments where workspace_id=wid and reverses_payment_id=reversal_id) then raise exception 'This payment has already been reversed'; end if;
     end if;
     insert into public.jp_payments(workspace_id,id,invoice_id,amount_cents,payment_date,reference,created_by,reverses_payment_id,original_amount_cents,undone_at) values(wid,payment->>'id',did,amount::bigint,(payment->>'date')::date,coalesce(payment->>'reference',''),v_actor,reversal_id,(payment->>'originalAmountCents')::bigint,(payment->>'undoneAt')::timestamptz);
     if reversal_id is not null then
      insert into public.jp_audit_logs(workspace_id,actor,request_id,action) values(wid,v_actor,p_request_id,'invoice_payment_undone');
     end if;
    end if;
   end loop;
   select coalesce(sum(case when reverses_payment_id is null then amount_cents else -amount_cents end),0) into paid from public.jp_payments where workspace_id=wid and invoice_id=did;
   if paid<0 or paid>(totals->>'totalCents')::bigint then raise exception 'Payments exceed invoice total'; end if;
  end if;
 end loop;
 update public.jp_workspaces set revision=revision+1,next_invoice=w.next_invoice,next_quotation=w.next_quotation,updated_at=now() where id=wid;
 insert into jpglass_private.requests values(wid,p_request_id,v_actor,md5(p_state::text||p_import::text));
 insert into public.jp_audit_logs(workspace_id,actor,request_id,action) values(wid,v_actor,p_request_id,case when importing then 'device_workspace_imported' else 'workspace_saved' end);
 return public.jp_load_workspace();
end;
$$;

commit;
