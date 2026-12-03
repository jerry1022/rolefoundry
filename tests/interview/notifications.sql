do $$
declare u uuid:=gen_random_uuid();other_user uuid:=gen_random_uuid();a uuid:=gen_random_uuid();f uuid:=gen_random_uuid();s jsonb;c jsonb;d jsonb;n integer;
 src uuid:=gen_random_uuid();company uuid:=gen_random_uuid();job uuid:=gen_random_uuid();newjob uuid:=gen_random_uuid();original_version uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email,email_confirmed_at) values(u,u::text||'@test.invalid',clock_timestamp()),(other_user,other_user::text||'@test.invalid',clock_timestamp());
 insert into public.profiles(user_id) values(u),(other_user);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 if public.notification_read()->>'enabled'<>'false' then raise exception 'notification default not private';end if;
 s:=public.notification_save('{"expectedRevision":0,"enabled":true,"locale":"zh-TW","followups":true,"jobChanges":true,"newJobs":false}');
 begin perform public.notification_save('{"expectedRevision":0,"enabled":true,"locale":"en","followups":true,"jobChanges":true,"newJobs":false}');raise exception 'stale update accepted';exception when others then if sqlerrm<>'RF_CONFLICT' then raise;end if;end;
 begin perform public.notification_save('{"expectedRevision":1,"enabled":"true","locale":"en","followups":true,"jobChanges":true,"newJobs":false}');raise exception 'string boolean accepted';exception when others then if sqlerrm<>'RF_INVALID_INPUT' then raise;end if;end;
 insert into public.applications(id,user_id,job_key,job_snapshot,cycle) values(a,u,gen_random_uuid(),'{}',1);
 insert into public.follow_up_tasks(id,application_id,title,due_at) values(f,a,'Private title must never be sent',clock_timestamp()+interval '1 hour');
 perform set_config('request.jwt.claims','{"role":"service_role"}',true);
 n:=public.notification_prepare();if n<>1 then raise exception 'followup not queued';end if;
 perform public.notification_prepare();
 if (select count(*) from public.notification_deliveries where user_id=u)<>1 then raise exception 'duplicate delivery';end if;
 c:=public.notification_claim();
 if public.notification_claim() is not null then raise exception 'duplicate lease';end if;
 if public.notification_begin((c->>'id')::uuid,gen_random_uuid()) is not null then raise exception 'wrong token accepted';end if;
 d:=public.notification_begin((c->>'id')::uuid,(c->>'token')::uuid);
 if d->'counts'->>'followups'<>'1' or d->>'locale'<>'zh-TW' or d::text like '%Private title%' then raise exception 'unsafe digest payload';end if;
 if not public.notification_settle((c->>'id')::uuid,(c->>'token')::uuid,'retry') then raise exception 'retry not persisted';end if;
 update public.notification_deliveries set ready_at=clock_timestamp() where id=(c->>'id')::uuid;
 c:=public.notification_claim();perform public.notification_begin((c->>'id')::uuid,(c->>'token')::uuid);
 if public.notification_settle((c->>'id')::uuid,gen_random_uuid(),'accepted') then raise exception 'wrong settlement accepted';end if;
 perform public.notification_settle((c->>'id')::uuid,(c->>'token')::uuid,'accepted');
 update public.notification_preferences set next_digest_at=clock_timestamp() where user_id=u;
 perform public.notification_prepare();
 if (select count(*) from public.notification_deliveries where user_id=u)<>1 then raise exception 'accepted event resent';end if;
 -- Rescheduling changes the event key. Completing it after lease acquisition blocks SMTP.
 update public.follow_up_tasks set due_at=due_at+interval '1 hour' where id=f;
 update public.notification_preferences set next_digest_at=clock_timestamp() where user_id=u;
 perform public.notification_prepare();c:=public.notification_claim();
 update public.follow_up_tasks set completed=true where id=f;
 if public.notification_begin((c->>'id')::uuid,(c->>'token')::uuid) is not null then raise exception 'completed followup sent';end if;
 update public.follow_up_tasks set completed=false where id=f;
 update public.notification_preferences set next_digest_at=clock_timestamp() where user_id=u;
 perform public.notification_prepare();c:=public.notification_claim();
 update public.notification_deliveries set lease_until=clock_timestamp()-interval '1 second' where id=(c->>'id')::uuid;
 perform public.notification_prepare();c:=public.notification_claim();
 if c is null then raise exception 'pre-SMTP crash did not recover';end if;
 perform public.notification_begin((c->>'id')::uuid,(c->>'token')::uuid);
 update public.notification_deliveries set lease_until=clock_timestamp()-interval '1 second' where id=(c->>'id')::uuid;
 perform public.notification_prepare();
 if (select state from public.notification_deliveries where id=(c->>'id')::uuid)<>'unknown' then raise exception 'ambiguous SMTP not fenced';end if;
 if public.notification_claim() is not null then raise exception 'ambiguous SMTP resent';end if;
 -- Real catalog visibility and published versions, using rollback-only authored fixtures.
 insert into public.sources(id,name,publisher,authorization_basis,rights_summary,allowed_hosts,permitted_fields,is_demo)
 values(src,'Notification fixture','Test','Synthetic transaction fixture','Synthetic metadata only',array['example.invalid'],array['title','company','track','specialization','summary','requirements'],false);
 insert into public.companies(id,name) values(company,company::text);
 insert into public.jobs(id,canonical_key,company_id,status,published_at) values(job,job::text,company,'published',clock_timestamp()),(newjob,newjob::text,company,'published',clock_timestamp());
 insert into public.job_versions(id,job_id,version,company_name,title,track,specialization,summary,responsibilities,conditions)
 values(original_version,job,1,'Fixture','Old title','Engineering & data','ai-llm-applications','Original',array[]::text[],'{"workAuthorization":null,"education":null,"experienceYears":null}'),
 (gen_random_uuid(),job,2,'Fixture','Changed title','Engineering & data','ai-llm-applications','Changed',array[]::text[],'{"workAuthorization":null,"education":null,"experienceYears":null}'),
 (gen_random_uuid(),newjob,1,'Fixture','New title','Engineering & data','ai-llm-applications','New',array[]::text[],'{"workAuthorization":null,"education":null,"experienceYears":null}');
 update public.jobs set current_version=2 where id=job;
 insert into public.job_sources(job_id,source_id,external_id,original_url) values(job,src,'changed','https://example.invalid/changed'),(newjob,src,'new','https://example.invalid/new');
 insert into public.applications(user_id,job_id,job_key,job_snapshot,cycle) values(u,job,job,jsonb_build_object('jobVersionId',original_version),1);
 update public.notification_preferences set new_jobs=true,enabled_at=clock_timestamp()-interval '1 minute',next_digest_at=clock_timestamp() where user_id=u;
 perform public.notification_prepare();c:=public.notification_claim();
 if c is null then raise exception 'catalog events missing';end if;
 update public.sources set status='revoked' where id=src;
 if public.notification_begin((c->>'id')::uuid,(c->>'token')::uuid) is not null then raise exception 'revoked source digest sent';end if;
 update public.sources set status='active' where id=src;
 update public.notification_preferences set next_digest_at=clock_timestamp() where user_id=u;
 perform public.notification_prepare();c:=public.notification_claim();
 d:=public.notification_begin((c->>'id')::uuid,(c->>'token')::uuid);
 if d->'counts'->>'jobChanges'<>'1' or d->'counts'->>'newJobs'<>'2' then raise exception 'wrong catalog digest counts: %',d;end if;
 perform public.notification_settle((c->>'id')::uuid,(c->>'token')::uuid,'accepted');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',other_user,'role','authenticated')::text,true);
 if public.notification_read()->>'revision'<>'0' or jsonb_array_length(public.notification_read()->'history')<>0 then raise exception 'cross owner read';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 s:=public.notification_save('{"expectedRevision":1,"enabled":false,"locale":"zh-TW","followups":true,"jobChanges":true,"newJobs":false}');
 perform set_config('request.jwt.claims','{"role":"service_role"}',true);
 if public.account_export_snapshot(u)->'notifications'->'preferences'->>'enabled'<>'false' then raise exception 'export missing preferences';end if;
 if public.account_export_snapshot(u)->'notifications'->'deliveries' @> '[{"token":"x"}]' then raise exception 'export leaked token';end if;
 if has_table_privilege('authenticated','public.notification_events','select') or has_function_privilege('authenticated','public.notification_begin(uuid,uuid)','execute') or has_function_privilege('anon','public.notification_read()','execute') then raise exception 'notification permissions';end if;
 delete from public.profiles where user_id=u;
 if exists(select 1 from public.notification_events where user_id=u) or exists(select 1 from public.notification_deliveries where user_id=u) then raise exception 'notification deletion cascade';end if;
 raise notice 'PASS: opt-in, revision, ownership, durable dedupe, SMTP retry/ambiguity, fresh facts, export and deletion';
end $$;
