-- JP Glass: apply in Supabase SQL Editor (or `supabase db push`).
-- One shared business workspace; only explicitly enrolled staff can access it.
create schema if not exists jpglass_private;
revoke all on schema jpglass_private from public;

create table public.jp_workspaces (
 id uuid primary key,
 revision bigint not null default 0 check (revision >= 0),
 business jsonb not null default '{}'::jsonb check (jsonb_typeof(business)='object'),
 catalog jsonb not null default '[]'::jsonb check (jsonb_typeof(catalog)='array'),
 next_invoice bigint not null default 1,
 next_quotation bigint not null default 1,
 updated_at timestamptz not null default now()
);
create table public.jp_staff (
 user_id uuid primary key references auth.users(id) on delete cascade,
 workspace_id uuid not null references public.jp_workspaces(id),
 role text not null check(role in ('admin','staff')),
 active boolean not null default true
);
create table public.jp_customers (
 workspace_id uuid not null references public.jp_workspaces(id),
 id text not null check(length(id) between 1 and 100),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 updated_at timestamptz not null default now(),
 primary key(workspace_id,id)
);
create table public.jp_quotations (
 workspace_id uuid not null references public.jp_workspaces(id),
 id text not null check(length(id) between 1 and 100),
 number text not null,
 status text not null check(status in ('draft','sent','accepted','rejected','cancelled')),
 data jsonb not null,
 business jsonb not null,
 created_at timestamptz not null default now(),
 created_by uuid references auth.users(id) on delete set null,
 primary key(workspace_id,id), unique(workspace_id,number)
);
create table public.jp_invoices (
 workspace_id uuid not null references public.jp_workspaces(id),
 id text not null check(length(id) between 1 and 100),
 number text not null,
 status text not null check(status in ('draft','sent','cancelled')),
 data jsonb not null,
 business jsonb not null,
 source_quotation_id text,
 created_at timestamptz not null default now(),
 created_by uuid references auth.users(id) on delete set null,
 primary key(workspace_id,id), unique(workspace_id,number),
 unique(workspace_id,source_quotation_id),
 foreign key(workspace_id,source_quotation_id) references public.jp_quotations(workspace_id,id)
);
create table public.jp_payments (
 workspace_id uuid not null,
 id text not null check(length(id) between 1 and 100),
 invoice_id text not null,
 amount_cents bigint not null check(amount_cents > 0 and amount_cents <= 9007199254740991),
 payment_date date not null,
 reference text not null default '' check(length(reference)<=150),
 created_at timestamptz not null default clock_timestamp(),
 created_by uuid references auth.users(id) on delete set null,
 primary key(workspace_id,id),
 foreign key(workspace_id,invoice_id) references public.jp_invoices(workspace_id,id)
);
create index jp_payments_invoice on public.jp_payments(workspace_id,invoice_id);
create index jp_invoice_status on public.jp_invoices(workspace_id,status,created_at desc);
create index jp_quotation_status on public.jp_quotations(workspace_id,status,created_at desc);
create table jpglass_private.requests (
 workspace_id uuid not null references public.jp_workspaces(id),
 request_id uuid not null,
 actor uuid not null,
 fingerprint text not null,
 primary key(workspace_id,request_id)
);
create table public.jp_audit_logs (
 id bigint generated always as identity primary key,
 workspace_id uuid not null references public.jp_workspaces(id),
 actor uuid not null,
 request_id uuid not null,
 action text not null,
 occurred_at timestamptz not null default now()
);

create function jpglass_private.member_role(p_workspace uuid) returns text
language sql stable security definer set search_path='' as $$
 select role from public.jp_staff
 where user_id=(select auth.uid()) and workspace_id=p_workspace and active;
$$;
-- SELECT policies call this helper. No helper grants access without auth.uid().
grant usage on schema jpglass_private to authenticated;
grant execute on function jpglass_private.member_role(uuid) to authenticated;

alter table public.jp_staff enable row level security;
create policy own_staff on public.jp_staff for select to authenticated using(user_id=(select auth.uid()));
alter table public.jp_workspaces enable row level security;
create policy staff_workspace on public.jp_workspaces for select to authenticated using(jpglass_private.member_role(id) is not null);
alter table public.jp_customers enable row level security;
alter table public.jp_quotations enable row level security;
alter table public.jp_invoices enable row level security;
alter table public.jp_payments enable row level security;
alter table public.jp_audit_logs enable row level security;
create policy staff_customers on public.jp_customers for select to authenticated using(jpglass_private.member_role(workspace_id) is not null);
create policy staff_quotations on public.jp_quotations for select to authenticated using(jpglass_private.member_role(workspace_id) is not null);
create policy staff_invoices on public.jp_invoices for select to authenticated using(jpglass_private.member_role(workspace_id) is not null);
create policy staff_payments on public.jp_payments for select to authenticated using(jpglass_private.member_role(workspace_id) is not null);
create policy admin_audit on public.jp_audit_logs for select to authenticated using(jpglass_private.member_role(workspace_id)='admin');
revoke all on public.jp_staff,public.jp_workspaces,public.jp_customers,public.jp_quotations,public.jp_invoices,public.jp_payments,public.jp_audit_logs from anon,authenticated;
grant select on public.jp_staff,public.jp_workspaces,public.jp_customers,public.jp_quotations,public.jp_invoices,public.jp_payments,public.jp_audit_logs to authenticated;

-- Exact numeric money calculations, with the same per-line half-up order as TS.
create function jpglass_private.discount_cents(p_base numeric,p_discount jsonb) returns numeric
language plpgsql immutable set search_path='' as $$
declare v numeric; typ text;
begin
 if p_discount is null or p_discount='null'::jsonb then return 0; end if;
 typ:=p_discount->>'type';
 if jsonb_typeof(p_discount->'value') is distinct from 'number' then raise exception 'Invalid discount'; end if;
 v:=(p_discount->>'value')::numeric;
 if v<0 or v>9007199254740991 or typ not in ('percentage','fixed') or typ is null then raise exception 'Invalid discount'; end if;
 if typ='percentage' then
  if v>100 then raise exception 'Discount exceeds 100 percent'; end if;
  v:=round(p_base*v/100);
 elsif trunc(v)<>v then raise exception 'Fixed discounts require integer cents'; end if;
 if v>p_base then raise exception 'Discount exceeds amount'; end if;
 return v;
end;
$$;
create function jpglass_private.totals(p_data jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare item jsonb; gross numeric; subtotal numeric:=0; reduction numeric; net numeric; gst numeric; total numeric; rate numeric; mode text; qty numeric; price numeric;
begin
 mode:=p_data->>'pricingMode';
 if mode is null or mode not in ('exclusive','inclusive','exempt') then raise exception 'Invalid pricing mode'; end if;
 rate:=coalesce((p_data->>'gstRate')::numeric,15);
 if rate<0 or rate>100 then raise exception 'Invalid GST rate'; end if;
 if jsonb_typeof(p_data->'items') is distinct from 'array' then raise exception 'Items must be an array'; end if;
 if jsonb_array_length(p_data->'items')<1 or jsonb_array_length(p_data->'items')>500 then raise exception 'Use between 1 and 500 items'; end if;
 for item in select value from jsonb_array_elements(p_data->'items') loop
  if coalesce(item->>'quantity','') !~ '^\d+(\.\d{1,6})?$' or jsonb_typeof(item->'unitPriceCents') is distinct from 'number' then raise exception 'Invalid quantity or unit price'; end if;
  qty:=(item->>'quantity')::numeric; price:=(item->>'unitPriceCents')::numeric;
  if qty<=0 or price<0 or trunc(price)<>price or price>9007199254740991 then raise exception 'Invalid quantity or unit price'; end if;
  if length(btrim(coalesce(item->>'description','')))=0 or length(item->>'description')>1200 or length(coalesce(item->>'unit',''))>12 or length(coalesce(item->>'colour',''))>80 then raise exception 'Invalid item description, unit or colour'; end if;
  gross:=round(qty*price);
  if gross>9007199254740991 then raise exception 'Line amount exceeds safe range'; end if;
  subtotal:=subtotal+gross-jpglass_private.discount_cents(gross,item->'discount');
 end loop;
 reduction:=jpglass_private.discount_cents(subtotal,p_data->'discount');
 net:=subtotal-reduction;
 gst:=case when mode='exempt' then 0 when mode='inclusive' then round(net*rate/(100+rate)) else round(net*rate/100) end;
 if mode='inclusive' then net:=net-gst; end if;
 total:=net+gst;
 if subtotal>9007199254740991 or total>9007199254740991 then raise exception 'Document amount exceeds safe range'; end if;
 return jsonb_build_object('subtotalCents',subtotal,'documentDiscountCents',reduction,'netCents',net,'gstCents',gst,'totalCents',total);
end;
$$;

create function public.jp_load_workspace() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare wid uuid; r text; w public.jp_workspaces%rowtype; docs jsonb;
begin
 select workspace_id,role into wid,r from public.jp_staff where user_id=(select auth.uid()) and active;
 if wid is null then raise exception 'Your account has not been enrolled as JP Glass staff' using errcode='42501'; end if;
 select * into w from public.jp_workspaces where id=wid;
 select coalesce(jsonb_agg(doc order by created_at desc,id),'[]'::jsonb) into docs from (
  select q.id,q.created_at,jsonb_build_object('id',q.id,'kind','quotation','status',q.status,'data',q.data,'business',q.business,'payments','[]'::jsonb,'createdAt',q.created_at) doc from public.jp_quotations q where q.workspace_id=wid
  union all
  select i.id,i.created_at,jsonb_build_object('id',i.id,'kind','invoice','status',i.status,'data',i.data||jsonb_build_object('amountPaidCents',coalesce((select sum(amount_cents) from public.jp_payments where workspace_id=wid and invoice_id=i.id),0)),'business',i.business,'payments',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'date',p.payment_date,'amountCents',p.amount_cents,'reference',p.reference) order by p.created_at,p.id) from public.jp_payments p where p.workspace_id=wid and p.invoice_id=i.id),'[]'::jsonb),'createdAt',i.created_at)||case when i.source_quotation_id is null then '{}'::jsonb else jsonb_build_object('sourceQuotationId',i.source_quotation_id) end from public.jp_invoices i where i.workspace_id=wid
 ) records;
 return jsonb_build_object('revision',w.revision,'role',r,'workspace',jsonb_build_object('version',1,'demo',false,'business',w.business,'catalog',w.catalog,'documents',docs,'customers',coalesce((select jsonb_agg(payload order by updated_at desc,id) from public.jp_customers where workspace_id=wid),'[]'::jsonb),'counters',jsonb_build_object('invoice',w.next_invoice,'quotation',w.next_quotation)));
end;
$$;

create function public.jp_save_workspace(p_state jsonb,p_expected_revision bigint,p_request_id uuid,p_import boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 wid uuid; v_actor uuid:=(select auth.uid()); member text; w public.jp_workspaces%rowtype;
 doc jsonb; customer jsonb; item jsonb; payment jsonb; existing jsonb; existing_payment public.jp_payments%rowtype;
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
   for payment in select value from jsonb_array_elements(doc->'payments') loop
    select * into existing_payment from public.jp_payments where workspace_id=wid and id=payment->>'id';
    if existing_payment.id is not null then
     if existing_payment.invoice_id<>did or existing_payment.amount_cents<>(payment->>'amountCents')::numeric or existing_payment.payment_date<>(payment->>'date')::date or existing_payment.reference<>coalesce(payment->>'reference','') then raise exception 'Recorded payments cannot be edited'; end if;
    else
     if status not in ('sent') or jsonb_typeof(payment->'amountCents') is distinct from 'number' then raise exception 'Only issued invoices can receive payments'; end if;
     amount:=(payment->>'amountCents')::numeric;
     if amount<=0 or trunc(amount)<>amount or amount>9007199254740991 then raise exception 'Invalid payment amount'; end if;
     if coalesce(payment->>'date','')!~'^\d{4}-\d{2}-\d{2}$' or (payment->>'date')::date>(now() at time zone 'Pacific/Auckland')::date then raise exception 'Invalid payment date';end if;
     insert into public.jp_payments(workspace_id,id,invoice_id,amount_cents,payment_date,reference,created_by) values(wid,payment->>'id',did,amount::bigint,(payment->>'date')::date,coalesce(payment->>'reference',''),v_actor);
    end if;
   end loop;
   select coalesce(sum(amount_cents),0) into paid from public.jp_payments where workspace_id=wid and invoice_id=did;
   if paid>(totals->>'totalCents')::bigint then raise exception 'Payments exceed invoice total'; end if;
  end if;
 end loop;
 update public.jp_workspaces set revision=revision+1,next_invoice=w.next_invoice,next_quotation=w.next_quotation,updated_at=now() where id=wid;
 insert into jpglass_private.requests values(wid,p_request_id,v_actor,md5(p_state::text||p_import::text));
 insert into public.jp_audit_logs(workspace_id,actor,request_id,action) values(wid,v_actor,p_request_id,case when importing then 'device_workspace_imported' else 'workspace_saved' end);
 return public.jp_load_workspace();
end;
$$;

revoke execute on all functions in schema jpglass_private from public,anon,authenticated;
grant execute on function jpglass_private.member_role(uuid) to authenticated;
revoke all on function public.jp_load_workspace() from public,anon;
revoke all on function public.jp_save_workspace(jsonb,bigint,uuid,boolean) from public,anon;
grant execute on function public.jp_load_workspace() to authenticated;
grant execute on function public.jp_save_workspace(jsonb,bigint,uuid,boolean) to authenticated;

-- Initial business facts and catalogue come from the existing application.
insert into public.jp_workspaces(id,business,catalog) values('00000000-0000-0000-0000-000000000001','{"companyName":"JP GLASS BALUSTRADES LIMITED","footerName":"JP GLASS BALUSTRADES","contactName":"Jun","phone":"021 090 98081","gstNumber":"114-861-205","bankName":"ASB","accountName":"JP GLASS BALUSTRADES LIMITED","accountNumber":"12-3136-0660749-00","footerMessage":"Thank you for your business."}'::jsonb,'[]'::jsonb);
