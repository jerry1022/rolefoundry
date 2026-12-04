-- Opt-in contact requests do not create Auth users, invitations or AI allowances.
create table public.identity_access_requests (
 id uuid primary key default gen_random_uuid(),
 email text,
 email_hash text not null unique check(email_hash ~ '^[0-9a-f]{64}$'),
 locale text not null check(locale in ('en','zh-TW','ja')),
 policy_version text not null check(policy_version='access-request-v1'),
 revision integer not null default 1 check(revision>0),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 created_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null default clock_timestamp()+interval '14 days',
 reviewed_at timestamptz,
 reviewed_by uuid references public.profiles(user_id) on delete set null,
 invitation_id uuid references public.invitations(id) on delete set null,
 mail_state text not null default 'none' check(mail_state in ('none','queued','leased','sending','retry','sent','unknown','failed','canceled')),
 mail_attempts integer not null default 0 check(mail_attempts between 0 and 3),
 mail_token uuid,
 mail_lease_until timestamptz,
 mail_available_at timestamptz not null default clock_timestamp(),
 mail_settled_at timestamptz,
 check(email is null or (length(email)<=254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
 check(status='rejected' or email is not null)
);
create index identity_access_requests_expiry on public.identity_access_requests(expires_at);
create index identity_access_requests_queue on public.identity_access_requests(mail_available_at,created_at) where mail_state in ('queued','retry');
create table public.identity_access_request_limits (
 bucket text not null check(length(bucket) between 1 and 80),
 window_start timestamptz not null,
 attempts integer not null check(attempts between 1 and 100000),
 expires_at timestamptz not null,
 primary key(bucket,window_start)
);
alter table public.identity_access_requests enable row level security;
alter table public.identity_access_request_limits enable row level security;
revoke all on public.identity_access_requests,public.identity_access_request_limits from public,anon,authenticated;
grant select,insert,update,delete on public.identity_access_requests,public.identity_access_request_limits to service_role;

create function public.identity_access_request_limit(p_bucket text,p_window timestamptz,p_limit integer) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 insert into public.identity_access_request_limits(bucket,window_start,attempts,expires_at)
 values(p_bucket,p_window,1,p_window+interval '2 days')
 on conflict(bucket,window_start) do update set attempts=identity_access_request_limits.attempts+1
 where identity_access_request_limits.attempts<p_limit;
 return found;
end $$;

create function public.identity_access_request_prune() returns void
language plpgsql security definer set search_path='' as $$
begin
 delete from public.identity_access_requests where expires_at<=clock_timestamp();
 delete from public.identity_access_request_limits where expires_at<=clock_timestamp();
 -- A lease abandoned before SMTP can be claimed again. SMTP uncertainty cannot.
 update public.identity_access_requests set mail_state='queued',mail_token=null,mail_lease_until=null,revision=revision+1
 where mail_state='leased' and mail_lease_until<=clock_timestamp();
 update public.identity_access_requests set mail_state='unknown',mail_token=null,mail_lease_until=null,mail_settled_at=clock_timestamp(),revision=revision+1
 where mail_state='sending' and mail_lease_until<=clock_timestamp();
end $$;

create function public.identity_access_request_submit(p_email text,p_locale text,p_policy text,p_bucket text) returns void
language plpgsql security definer set search_path='' as $$
declare e text:=lower(btrim(p_email));h text;
begin
 if e is null or length(e)>254 or e !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
 or p_locale is null or p_locale not in ('en','zh-TW','ja') or p_policy is distinct from 'access-request-v1'
 or p_bucket is null or p_bucket !~ '^[0-9a-f]{64}$' then raise exception 'RF_INVALID_INPUT';end if;
 perform pg_advisory_xact_lock(hashtextextended('identity:access-intake',0));
 perform public.identity_access_request_prune();
 if not public.identity_access_request_limit('ip:'||p_bucket,date_trunc('hour',clock_timestamp()),3)
 or not public.identity_access_request_limit('intake',date_trunc('day',clock_timestamp() at time zone 'UTC') at time zone 'UTC',100)
 then raise exception 'RF_ACCESS_RATE_LIMIT';end if;
 h:=public.identity_email_hash(e);
 -- Every valid intake has the same HTTP receipt, including duplicates and existing users.
 if exists(select 1 from public.identity_access_requests where email_hash=h)
 or exists(select 1 from auth.users a join public.profiles p on p.user_id=a.id where lower(a.email)=e)
 or exists(select 1 from public.invitations where email_hash=h and used_at is null and expires_at>clock_timestamp()) then return;end if;
 if (select count(*) from public.identity_access_requests)>=1500 then raise exception 'RF_ACCESS_RATE_LIMIT';end if;
 insert into public.identity_access_requests(email,email_hash,locale,policy_version) values(e,h,p_locale,p_policy);
end $$;

create function public.identity_access_request_rows(p_before timestamptz default null,p_id uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=public.identity_require_admin();rows jsonb;last_time timestamptz;last_id uuid;
begin
 if (p_before is null)<>(p_id is null) then raise exception 'RF_INVALID_INPUT';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'email',r.email,'locale',r.locale,'revision',r.revision,'status',r.status,
 'createdAt',r.created_at,'expiresAt',r.expires_at,'reviewedAt',r.reviewed_at,'invitationExpiresAt',i.expires_at,
 'mailState',r.mail_state,'mailAttempts',r.mail_attempts,'mailSettledAt',r.mail_settled_at) order by r.created_at desc,r.id desc),'[]'::jsonb),
 (array_agg(r.created_at order by r.created_at desc,r.id desc))[20],(array_agg(r.id order by r.created_at desc,r.id desc))[20]
 into rows,last_time,last_id
 from(select * from public.identity_access_requests where expires_at>clock_timestamp() and (p_before is null or (created_at,id)<(p_before,p_id)) order by created_at desc,id desc limit 20) r
 left join public.invitations i on i.id=r.invitation_id;
 return jsonb_build_object('ownerId',u,'data',rows,'next',case when last_id is not null and exists(select 1 from public.identity_access_requests where expires_at>clock_timestamp() and (created_at,id)<(last_time,last_id)) then jsonb_build_object('createdAt',last_time,'id',last_id) else null end);
end $$;

create function public.identity_access_request_review(p_id uuid,p_expected integer,p_decision text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=public.identity_require_admin();r public.identity_access_requests%rowtype;receipt jsonb;
begin
 if p_decision is null or p_decision not in ('approve','reject') or p_expected is null or p_expected<1 then raise exception 'RF_INVALID_INPUT';end if;
 select * into r from public.identity_access_requests where id=p_id and expires_at>clock_timestamp() for update;
 if not found then raise exception 'RF_NOT_FOUND';end if;
 perform public.identity_require_admin();
 if r.revision<>p_expected or r.status<>'pending' then raise exception 'RF_CONFLICT';end if;
 if p_decision='approve' then
  if exists(select 1 from auth.users a join public.profiles p on p.user_id=a.id where lower(a.email)=r.email) then raise exception 'RF_CONFLICT';end if;
  receipt:=public.identity_create_invitation(r.email,clock_timestamp()+interval '7 days');
  update public.identity_access_requests set status='approved',revision=revision+1,reviewed_at=clock_timestamp(),reviewed_by=u,
   invitation_id=(receipt->>'id')::uuid,mail_state='queued',mail_available_at=clock_timestamp() where id=r.id;
 else
  update public.identity_access_requests set status='rejected',email=null,revision=revision+1,reviewed_at=clock_timestamp(),reviewed_by=u where id=r.id;
 end if;
 insert into public.identity_audit(actor_id,action,resource_id) values(u,'access_request.'||p_decision,r.id);
 return jsonb_build_object('reviewed',true);
end $$;

create function public.identity_access_request_mail_retry(p_id uuid,p_expected integer) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=public.identity_require_admin();r public.identity_access_requests%rowtype;
begin
 select * into r from public.identity_access_requests where id=p_id and expires_at>clock_timestamp() for update;
 if not found then raise exception 'RF_NOT_FOUND';end if;
 perform public.identity_require_admin();
 if r.revision is distinct from p_expected or r.status<>'approved' or r.mail_state not in ('unknown','failed') or r.mail_attempts>=3
 or not exists(select 1 from public.invitations where id=r.invitation_id and used_at is null and expires_at>clock_timestamp()) then raise exception 'RF_CONFLICT';end if;
 update public.identity_access_requests set mail_state='queued',mail_available_at=clock_timestamp(),revision=revision+1,mail_token=null,mail_lease_until=null where id=r.id;
 insert into public.identity_audit(actor_id,action,resource_id) values(u,'access_request.mail_retry',r.id);
end $$;

create function public.identity_access_request_mail_claim() returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.identity_access_requests%rowtype;t uuid:=gen_random_uuid();
begin
 perform public.identity_access_request_prune();
 select * into r from public.identity_access_requests where status='approved' and mail_state in ('queued','retry') and mail_attempts<3
 and mail_available_at<=clock_timestamp() and expires_at>clock_timestamp() order by mail_available_at,created_at,id for update skip locked limit 1;
 if not found then return null;end if;
 update public.identity_access_requests set mail_state='leased',mail_token=t,mail_lease_until=clock_timestamp()+interval '2 minutes',revision=revision+1 where id=r.id;
 return jsonb_build_object('id',r.id,'token',t);
end $$;

create function public.identity_access_request_mail_begin(p_id uuid,p_token uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.identity_access_requests%rowtype;i public.invitations%rowtype;today timestamptz:=date_trunc('day',clock_timestamp() at time zone 'UTC') at time zone 'UTC';
begin
 select * into r from public.identity_access_requests where id=p_id and mail_token=p_token and mail_state='leased' and mail_lease_until>clock_timestamp() for update;
 if not found then return null;end if;
 select * into i from public.invitations where id=r.invitation_id and used_at is null and expires_at>clock_timestamp();
 if not found or r.expires_at<=clock_timestamp() then
  update public.identity_access_requests set mail_state='canceled',mail_token=null,mail_lease_until=null,revision=revision+1 where id=r.id;return null;
 end if;
 if not public.identity_access_request_limit('invitation-mail',today,50) then
  update public.identity_access_requests set mail_state='queued',mail_available_at=today+interval '1 day',mail_token=null,mail_lease_until=null,revision=revision+1 where id=r.id;return null;
 end if;
 update public.identity_access_requests set mail_state='sending',mail_attempts=mail_attempts+1,revision=revision+1 where id=r.id;
 return jsonb_build_object('id',r.id,'email',r.email,'locale',r.locale,'expiresAt',i.expires_at);
end $$;

create function public.identity_access_request_mail_settle(p_id uuid,p_token uuid,p_outcome text) returns boolean
language plpgsql security definer set search_path='' as $$
declare r public.identity_access_requests%rowtype;
begin
 if p_outcome is null or p_outcome not in ('accepted','retry','unknown') then raise exception 'RF_INVALID_INPUT';end if;
 select * into r from public.identity_access_requests where id=p_id and mail_token=p_token and mail_state='sending' for update;
 if not found then return false;end if;
 update public.identity_access_requests set mail_state=case when p_outcome='accepted' then 'sent' when p_outcome='unknown' then 'unknown' when r.mail_attempts>=3 then 'failed' else 'retry' end,
  mail_available_at=clock_timestamp()+make_interval(mins=>5*r.mail_attempts),mail_settled_at=clock_timestamp(),mail_token=null,mail_lease_until=null,revision=revision+1 where id=r.id;
 return true;
end $$;

revoke all on function public.identity_access_request_limit(text,timestamptz,integer),public.identity_access_request_prune(),public.identity_access_request_submit(text,text,text,text),public.identity_access_request_rows(timestamptz,uuid),public.identity_access_request_review(uuid,integer,text),public.identity_access_request_mail_retry(uuid,integer),public.identity_access_request_mail_claim(),public.identity_access_request_mail_begin(uuid,uuid),public.identity_access_request_mail_settle(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.identity_access_request_submit(text,text,text,text),public.identity_access_request_prune(),public.identity_access_request_mail_claim(),public.identity_access_request_mail_begin(uuid,uuid),public.identity_access_request_mail_settle(uuid,uuid,text) to service_role;
grant execute on function public.identity_access_request_rows(timestamptz,uuid),public.identity_access_request_review(uuid,integer,text),public.identity_access_request_mail_retry(uuid,integer) to authenticated;
notify pgrst,'reload schema';
