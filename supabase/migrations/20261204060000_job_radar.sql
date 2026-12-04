-- One private preference record per owner. A cleared record retains its revision to reject stale writes.
create table public.job_radar_preferences (
 user_id uuid primary key references public.profiles(user_id) on delete cascade,
 revision integer not null default 1 check(revision>0), preferences jsonb,
 last_reviewed_at timestamptz
);
alter table public.job_radar_preferences enable row level security;
revoke all on public.job_radar_preferences from public,anon,authenticated;
create function public.job_radar_read() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();r public.job_radar_preferences%rowtype;begin
 select * into r from public.job_radar_preferences where user_id=u;
 return jsonb_build_object('ownerId',u,'revision',coalesce(r.revision,0),'preferences',r.preferences,'lastReviewedAt',r.last_reviewed_at);
end $$;
create function public.job_radar_change(p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();r public.job_radar_preferences%rowtype;p jsonb;v_operation text;begin
 v_operation:=p_data->>'operation';
 if v_operation is null or v_operation not in ('save','clear','review') or not public.application_keys(p_data,
 case when v_operation='save' then array['operation','expectedRevision','preferences'] else array['operation','expectedRevision'] end)
 or jsonb_typeof(p_data->'expectedRevision') is distinct from 'number' then raise exception 'RF_INVALID_INPUT';end if;
 select * into r from public.job_radar_preferences where user_id=u for update;
 if p_data->'expectedRevision'<>to_jsonb(coalesce(r.revision,0)) then raise exception 'RF_CONFLICT';end if;
 if v_operation='save' then
 p:=p_data->'preferences';
 if not public.application_keys(p,array['query','track','workplaces','levels','location','experienceYears','minimumSalary','currency','interval','includeUnknown'])
 or jsonb_typeof(p->'query') is distinct from 'string' or not public.application_text(p->>'query',200)
 or jsonb_typeof(p->'location') is distinct from 'string' or not public.application_text(p->>'location',200)
 or jsonb_typeof(p->'track') is distinct from 'string' or p->>'track' not in ('','Engineering & data','Product & strategy','Marketing & operations','Design & content')
 or jsonb_typeof(p->'currency') is distinct from 'string' or p->>'currency' !~ '^[A-Z]{3}$'
 or jsonb_typeof(p->'interval') is distinct from 'string' or p->>'interval' not in ('hour','month','year')
 or jsonb_typeof(p->'includeUnknown') is distinct from 'boolean'
 or jsonb_typeof(p->'workplaces') is distinct from 'array' or jsonb_typeof(p->'levels') is distinct from 'array'
 or jsonb_typeof(p->'experienceYears') not in ('number','null') or jsonb_typeof(p->'minimumSalary') not in ('number','null') then raise exception 'RF_INVALID_INPUT';end if;
 if jsonb_array_length(p->'workplaces')>3 or exists(select 1 from jsonb_array_elements(p->'workplaces') x where jsonb_typeof(x)<>'string' or x#>>'{}' not in ('Remote','Hybrid','On-site'))
 or (select count(*)<>count(distinct x) from jsonb_array_elements(p->'workplaces') x)
 or jsonb_array_length(p->'levels')>5 or exists(select 1 from jsonb_array_elements(p->'levels') x where jsonb_typeof(x)<>'string' or x#>>'{}' not in ('Intern','Entry','Mid','Senior','Lead'))
 or (select count(*)<>count(distinct x) from jsonb_array_elements(p->'levels') x)
 or (p->>'experienceYears')::numeric not between 0 and 80
 or (p->>'minimumSalary')::numeric<=0 or (p->>'minimumSalary')::numeric>1000000000 then raise exception 'RF_INVALID_INPUT';end if;
 elsif v_operation='review' and r.preferences is null then raise exception 'RF_CONFLICT';end if;
 perform public.account_export_invalidate(u);
 insert into public.job_radar_preferences(user_id,revision,preferences,last_reviewed_at)
 values(u,coalesce(r.revision,0)+1,case when v_operation='save' then p when v_operation='clear' then null else r.preferences end,
 case when v_operation='review' then clock_timestamp() when v_operation='clear' then null else r.last_reviewed_at end)
 on conflict(user_id) do update set revision=excluded.revision,preferences=excluded.preferences,last_reviewed_at=excluded.last_reviewed_at;
 return public.job_radar_read();
end $$;
create trigger account_export_radar_change before delete on public.job_radar_preferences for each row execute function public.account_export_privacy_change();
alter function public.account_export_snapshot(uuid) rename to account_export_snapshot_before_radar;
create function public.account_export_snapshot(u uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb:=public.account_export_snapshot_before_radar(u);begin
 return jsonb_set(v,'{data,jobRadar}',coalesce((select jsonb_agg(jsonb_build_object('preferences',preferences,'lastReviewedAt',last_reviewed_at,'revision',revision)) from public.job_radar_preferences where user_id=u and preferences is not null),'[]'::jsonb));
end $$;
revoke all on function public.job_radar_read(),public.job_radar_change(jsonb),public.account_export_snapshot(uuid),public.account_export_snapshot_before_radar(uuid) from public,anon,authenticated,service_role;
grant execute on function public.job_radar_read(),public.job_radar_change(jsonb) to authenticated;
grant execute on function public.account_export_snapshot(uuid),public.account_export_snapshot_before_radar(uuid) to service_role;
