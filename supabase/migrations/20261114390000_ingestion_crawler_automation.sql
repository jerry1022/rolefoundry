-- Crawler automation: owner-enabled automatic publication and closure for approved feeds.
-- Defaults stay off; uploads and existing feeds keep explicit human review.
alter table public.ingestion_feed_settings
 add column auto_publish boolean not null default false,
 add column close_missing boolean not null default false;

create or replace function public.ingestion_feed_setting_json(p_source uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('sourceId',s.id,'name',s.name,'kind',s.kind,'sourceStatus',s.status,'revision',coalesce(f.revision,0),
 'feedId',f.feed_id,'feedRevision',f.feed_revision,'enabled',coalesce(f.enabled,false),'intervalMinutes',coalesce(f.interval_seconds/60,1440),
 'ownerId',f.owner_id,'nextFetchAt',f.next_fetch_at,'manualPause',coalesce(f.manual_pause,false),'pauseUntil',f.pause_until,'providerWait',f.provider_wait,'lastError',f.last_error,
 'autoPublish',coalesce(f.auto_publish,false),'closeMissing',coalesce(f.close_missing,false))
 from public.sources s left join public.ingestion_feed_settings f on f.source_id=s.id where s.id=p_source
$$;

-- A separate policy decision from retrieval settings. Closing missing postings also needs the
-- source's explicit closure capability. Any change bumps the revision, staling queued runs.
create function public.ingestion_feed_automation(p_source uuid,p_expected bigint,p_auto boolean,p_close boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.ingestion_admin_lock();f public.ingestion_feed_settings%rowtype;
begin
 if p_expected is null or p_expected<1 or p_auto is null or p_close is null then raise exception 'RF_INVALID_INPUT';end if;
 if not exists(select 1 from public.sources where id=p_source and status='active' and kind='jobs') then raise exception 'RF_NOT_FOUND';end if;
 select * into f from public.ingestion_feed_settings where source_id=p_source for update;
 if not found or f.revision<>p_expected then raise exception 'RF_CONFLICT';end if;
 if p_close and not coalesce((select allow_closure from public.ingestion_settings where source_id=p_source),false) then raise exception 'RF_CONFLICT';end if;
 update public.ingestion_feed_settings set auto_publish=p_auto,close_missing=p_close,owner_id=u,revision=revision+1,updated_at=clock_timestamp() where source_id=p_source;
 insert into public.ingestion_audit(actor_id,resource_id,action) values(u,p_source,'source.feed_automation');
 return public.ingestion_feed_setting_json(p_source);
end $$;

-- The crawl step needs the postings this source links to (stalest first) and the reviewed
-- dictionary, so it can detect closures and map skills without creating review issues.
create or replace function public.ingestion_feed_load(p_task uuid,p_token uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid:=public.ingestion_feed_worker_lock(p_task,p_token);r public.ingestion_feed_runs%rowtype;f public.ingestion_feed_settings%rowtype;
begin
 select * into r from public.ingestion_feed_runs where id=v_id;select * into f from public.ingestion_feed_settings where source_id=r.source_id;
 return jsonb_build_object('source',public.ingestion_source_json(r.source_id),'feedId',r.feed_id,'feedRevision',r.feed_revision,
 'waitSeconds',coalesce(least(86400,greatest(0,ceil(extract(epoch from f.pause_until-clock_timestamp()))))::integer,0),
 'crawl',jsonb_build_object('closeMissing',f.close_missing,'dictionary',public.dictionary_get(),
  'known',coalesce((select jsonb_agg(jsonb_build_object('externalId',k.external_id,'url',k.original_url,'lastSeenAt',k.last_seen_at) order by k.last_seen_at asc nulls first,k.external_id)
   from (select external_id,original_url,last_seen_at from public.job_sources where source_id=r.source_id and freshness<>'closed' order by last_seen_at asc nulls first,external_id limit 5000) k),'[]'::jsonb)));
end $$;

-- Decides eligible rows of a feed batch as the administrator who queued the run, through the
-- same reviewed decision function. A row that fails any check stays pending for manual review.
create function public.ingestion_auto_publish(p_batch uuid) returns integer language plpgsql security definer set search_path='' as $$
declare b public.import_batches%rowtype;f public.ingestion_feed_settings%rowtype;r public.review_items%rowtype;
 v_decision text;v_count integer:=0;v_claims text;v_sub text;v_role text;
begin
 select * into b from public.import_batches where id=p_batch;
 if not found or b.input_origin<>'feed' or b.created_by is null then return 0;end if;
 select * into f from public.ingestion_feed_settings where source_id=b.source_id;
 if not found or not f.auto_publish then return 0;end if;
 v_claims:=current_setting('request.jwt.claims',true);v_sub:=current_setting('request.jwt.claim.sub',true);v_role:=current_setting('request.jwt.claim.role',true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b.created_by,'role','authenticated')::text,true);
 perform set_config('request.jwt.claim.sub','',true);perform set_config('request.jwt.claim.role','',true);
 for r in select * from public.review_items where batch_id=p_batch and state in ('pending','unchanged') order by position loop
  v_decision:=case
   when r.state='unchanged' then 'confirm'
   when r.normalized->>'disposition'='closure' and r.normalized->>'targetId' is not null then 'close'
   when r.normalized->>'disposition'='pending-review' and r.normalized->>'state'='active'
    and jsonb_array_length(r.normalized->'candidateIds')=0
    and not exists(select 1 from jsonb_array_elements(r.normalized->'issues') i where (i->>'blocking')::boolean) then 'publish'
  end;
  continue when v_decision is null;
  begin
   perform public.ingestion_review_decide(r.id,r.revision,v_decision,case when v_decision='publish' then r.normalized->'candidate' end,
    'Automatic '||v_decision||' from an approved feed with automation enabled.',false,'auto:'||r.id::text);
   v_count:=v_count+1;
  exception when others then
   insert into public.ingestion_audit(actor_id,resource_id,action) values(b.created_by,r.id,'review.auto_skipped');
  end;
 end loop;
 perform set_config('request.jwt.claims',coalesce(v_claims,''),true);
 perform set_config('request.jwt.claim.sub',coalesce(v_sub,''),true);perform set_config('request.jwt.claim.role',coalesce(v_role,''),true);
 if v_count>0 then insert into public.ingestion_audit(actor_id,resource_id,action) values(b.created_by,p_batch,'batch.auto_published');end if;
 return v_count;
end $$;

create or replace function public.ingestion_task_publish(p_task uuid,p_token uuid,p_output jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid:=public.ingestion_worker_lock(p_task,p_token);b public.import_batches%rowtype;r jsonb;original jsonb;v_source_record uuid;v_seen integer[]:='{}';v_current jsonb;v_sealed jsonb;v_candidates jsonb;v_key text;
begin
 select * into b from public.import_batches where id=v_id;
 if b.context_snapshot is null or b.context_snapshot is distinct from public.ingestion_context(v_id) then raise exception 'RF_STALE_INPUT';end if;
 if p_output->>'recipe' is distinct from 'import-normalize-v1' or p_output->>'sourceFingerprint' is distinct from b.source_fingerprint or p_output->'dictionaryVersion' is distinct from b.context_snapshot->'dictionary'->'version' or p_output->'total' is distinct from b.content->'total' or p_output->'rejected' is distinct from b.content->'rejected' or jsonb_typeof(p_output->'rows') is distinct from 'array' or jsonb_array_length(p_output->'rows')<>jsonb_array_length(b.content->'rows') or octet_length(p_output::text)>4194304 then raise exception 'RF_INVALID_INPUT';end if;
 for r in select value from jsonb_array_elements(p_output->'rows') loop
  select value into original from jsonb_array_elements(b.content->'rows') where value->'position'=r->'position';
  if original is null or (r->>'position')::integer=any(v_seen) or r->'externalId' is distinct from original->'externalId' or r->'url' is distinct from original->'url' or r->'state' is distinct from original->'state' or r->'sourceFields' is distinct from original->'fields' or jsonb_typeof(r->'candidate') is distinct from 'object' or jsonb_typeof(r->'issues') is distinct from 'array' then raise exception 'RF_INVALID_INPUT';end if;
  v_seen:=array_append(v_seen,(r->>'position')::integer);
  select value->'target' into v_sealed from jsonb_array_elements(b.context_snapshot->'existing') where value->>'externalId'=r->>'externalId';
  if r->'targetId' is distinct from coalesce(v_sealed->'id','null'::jsonb) or r->'targetVersionId' is distinct from coalesce(v_sealed->'versionId','null'::jsonb) or r->'targetRevision' is distinct from coalesce(v_sealed->'revision','null'::jsonb) then raise exception 'RF_INVALID_INPUT';end if;
  select coalesce(jsonb_agg(candidate->'id'),'[]'::jsonb) into v_candidates from jsonb_array_elements(b.context_snapshot->'matches') match cross join lateral jsonb_array_elements(match->'candidates') candidate where match->>'externalId'=r->>'externalId';
  if r->'candidateIds' is distinct from v_candidates then raise exception 'RF_INVALID_INPUT';end if;
  v_key:=coalesce(v_sealed->'draft'->>case b.context_snapshot->'source'->>'kind' when 'jobs' then 'canonicalKey' else 'key' end,public.ingestion_reference_key(b.source_id,r->>'externalId'));
  if b.context_snapshot->'source'->>'kind'='jobs' then
   if r->'candidate'->>'canonicalKey' is distinct from v_key then raise exception 'RF_INVALID_INPUT';end if;
  else
   if r->'candidate'->>'key' is distinct from v_key or r->'candidate'->>'sourceId' is distinct from b.source_id::text or r->'candidate'->>'providerId' is distinct from b.context_snapshot->'source'->'provider'->>'id' or r->'candidate'->'url' is distinct from r->'url' then raise exception 'RF_INVALID_INPUT';end if;
  end if;
  if v_sealed is not null then
   v_current:=case b.context_snapshot->'source'->>'kind' when 'jobs' then public.catalog_ingestion_target((r->>'targetId')::uuid) else public.learning_ingestion_target((r->>'targetId')::uuid) end;
   if v_current is distinct from v_sealed then raise exception 'RF_STALE_INPUT';end if;
  end if;
  insert into public.source_records(source_id,external_id,latest_batch_id,source_fields,original_url,state) values(b.source_id,r->>'externalId',v_id,r->'sourceFields',r->>'url',r->>'state')
  on conflict(source_id,external_id) do update set latest_batch_id=v_id,source_fields=excluded.source_fields,original_url=excluded.original_url,state=excluded.state,revision=public.source_records.revision+1 where coalesce((select sequence from public.import_batches where id=public.source_records.latest_batch_id),0)<=b.sequence;
  select id into v_source_record from public.source_records where source_id=b.source_id and external_id=r->>'externalId';
  insert into public.review_items(batch_id,position,source_record_id,normalized,state) values(v_id,(r->>'position')::integer,v_source_record,r,case when r->>'disposition'='unchanged' then 'unchanged' else 'pending' end);
 end loop;
 update public.import_batches set stage='review',output=p_output,revision=revision+1 where id=v_id;
 -- Owner-enabled feed automation decides eligible rows inside this same transaction.
 perform public.ingestion_auto_publish(v_id);
 -- A source change, owner change or lease loss during publication rolls back all rows.
 perform public.ingestion_worker_lock(p_task,p_token);
 update public.tasks set status='succeeded',result_ref=v_id,finished_at=clock_timestamp(),worker_id=null,lease_token=null,lease_expires_at=null where id=p_task;
 insert into public.ingestion_audit(actor_id,resource_id,action) values(b.created_by,v_id,'batch.review_ready');return jsonb_build_object('resultRef',v_id);
 exception when invalid_text_representation or numeric_value_out_of_range then raise exception 'RF_INVALID_INPUT';
end $$;


revoke all on function public.ingestion_feed_automation(uuid,bigint,boolean,boolean) from public,anon;
grant execute on function public.ingestion_feed_automation(uuid,bigint,boolean,boolean) to authenticated,service_role;
revoke all on function public.ingestion_auto_publish(uuid) from public,anon,authenticated,service_role;
revoke all on function public.ingestion_feed_setting_json(uuid),public.ingestion_feed_load(uuid,uuid),public.ingestion_task_publish(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.ingestion_feed_load(uuid,uuid),public.ingestion_task_publish(uuid,uuid,jsonb),public.ingestion_feed_setting_json(uuid) to service_role;
