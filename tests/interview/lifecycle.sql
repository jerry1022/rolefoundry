-- Run after the interview migration inside a transaction that is rolled back.
do $$
declare u uuid:=gen_random_uuid();other_user uuid:=gen_random_uuid();s jsonb;c jsonb;id uuid;code text;begin
 insert into auth.users(id,email) values(u,u::text||'@test.invalid'),(other_user,other_user::text||'@test.invalid');
 insert into public.profiles(user_id) values(u),(other_user);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 s:=public.interview_create('{"locale":"ja","level":"mid","weeklyHours":2}', 'test-create-1');id:=(s->>'id')::uuid;
 if public.interview_create('{"locale":"ja","level":"mid","weeklyHours":2}', 'test-create-1')->>'id'<>id::text then raise exception 'duplicate create';end if;
 s:=public.interview_save(id,1,'{"project":"I compared a baseline using a fixed test set."}');
 begin perform public.interview_save(id,1,'{}');raise exception 'stale save accepted';exception when others then if sqlerrm<>'RF_CONFLICT' then raise;end if;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',other_user,'role','authenticated')::text,true);
 begin perform public.interview_find(id);raise exception 'cross-owner read';exception when others then if sqlerrm<>'RF_NOT_FOUND' then raise;end if;end;
 begin perform public.interview_save(id,2,'{}');raise exception 'cross-owner write';exception when others then if sqlerrm<>'RF_NOT_FOUND' then raise;end if;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 perform public.interview_seal(id,2);
 begin perform public.interview_save(id,2,'{}');raise exception 'sealed mutation';exception when others then if sqlerrm<>'RF_CONFLICT' then raise;end if;end;
 begin perform public.interview_claim(id,u);raise exception 'missing consent accepted';exception when others then if sqlerrm<>'RF_CONSENT_REQUIRED' then raise;end if;end;
 perform public.identity_grant_consent('interview','2026-12-01');
 c:=public.interview_claim(id,u);
 begin perform public.interview_claim(id,u);raise exception 'duplicate lease';exception when others then if sqlerrm<>'RF_CONFLICT' then raise;end if;end;
 if public.interview_settle(id,u,gen_random_uuid(),null,null,'RF_UNAVAILABLE') then raise exception 'wrong lease token accepted';end if;
 -- Expired leases can be reclaimed; old workers cannot publish into the new run.
 update public.interview_sessions set lease_until=clock_timestamp()-interval '1 second' where interview_sessions.id=(s->>'id')::uuid;
 declare old_token uuid:=(c->>'token')::uuid;begin
  c:=public.interview_claim((s->>'id')::uuid,u);
  if public.interview_settle((s->>'id')::uuid,u,old_token,'{}','{}',null) then raise exception 'expired worker published';end if;
 end;
 if not (public.account_export_snapshot(u)->'interviews' @> jsonb_build_array(jsonb_build_object('id',s->>'id'))) then raise exception 'missing interview export';end if;
 perform public.identity_revoke_consent('interview');
 if public.interview_settle(id,u,(c->>'token')::uuid,'{}','{}',null) then raise exception 'revoked consent published';end if;
 perform public.interview_delete(id);
 if exists(select 1 from public.interview_runs where session_id=(s->>'id')::uuid) then raise exception 'runs not removed';end if;
 if exists(select 1 from public.interview_sessions x where x.id=(s->>'id')::uuid) then raise exception 'session not removed';end if;
 -- Successful publication is terminal and repeat claims are idempotent.
 s:=public.interview_create('{"locale":"en","level":"mid","weeklyHours":1}', 'test-success-1');id:=(s->>'id')::uuid;
 perform public.interview_save(id,1,'{"project":"I built a test baseline."}');perform public.interview_seal(id,2);
 perform public.identity_grant_consent('interview','2026-12-01');c:=public.interview_claim(id,u);
 if not public.interview_settle(id,u,(c->>'token')::uuid,'{"feedback":{"reviews":[]},"plan":[{"week":1,"practice":"Build a baseline"}]}','{}',null) then raise exception 'publish failed';end if;
 if public.interview_claim(id,u)->>'completed'<>'true' then raise exception 'completed claim not idempotent';end if;
 -- Practice evidence is private, revision checked and protected against repeated review clicks.
 s:=public.interview_find(id);
 s:=public.interview_practice(id,jsonb_build_object('expectedRevision',s->'revision','index',0,'evidenceUrl','https://example.com/project','reviewed',true));
 if s->'practice'->'0'->>'reviews'<>'1' or (s->'practice'->'0'->>'nextDue')::timestamptz<clock_timestamp()+interval '23 hours' then raise exception 'review schedule incorrect';end if;
 begin perform public.interview_practice(id,jsonb_build_object('expectedRevision',s->'revision','index',0,'evidenceUrl','','reviewed',true));raise exception 'duplicate review accepted';exception when others then if sqlerrm<>'RF_CONFLICT' then raise;end if;end;
 begin perform public.interview_practice(id,jsonb_build_object('expectedRevision',(s->>'revision')::integer-1,'index',0,'evidenceUrl','','reviewed',false));raise exception 'stale practice accepted';exception when others then if sqlerrm<>'RF_CONFLICT' then raise;end if;end;
 begin perform public.interview_practice(id,jsonb_build_object('expectedRevision',s->'revision','index',0,'evidenceUrl','javascript:alert(1)','reviewed',false));raise exception 'unsafe evidence accepted';exception when others then if sqlerrm<>'RF_INVALID_INPUT' then raise;end if;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',other_user,'role','authenticated')::text,true);
 begin perform public.interview_practice(id,jsonb_build_object('expectedRevision',s->'revision','index',0,'evidenceUrl','','reviewed',false));raise exception 'foreign practice accepted';exception when others then if sqlerrm<>'RF_NOT_FOUND' then raise;end if;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 s:=public.interview_create('{"locale":"en","level":"mid","weeklyHours":1,"roleContext":"Build a reliable RAG platform"}', 'context-create-1');
 if s->>'role_context'<>'Build a reliable RAG platform' then raise exception 'missing role context';end if;
 begin perform public.interview_create('{"locale":"en","level":"mid","weeklyHours":1,"roleContext":"Changed context"}', 'context-create-1');raise exception 'context idempotency accepted';exception when others then if sqlerrm<>'RF_CONFLICT' then raise;end if;end;
 -- Profile cascade removes both the transcript and its run metadata.
 delete from public.profiles where user_id=u;
 if exists(select 1 from public.interview_sessions where user_id=u) then raise exception 'profile cascade failed';end if;
 raise notice 'PASS: idempotency, revisions, owner isolation, sealing, consent, leases and deletion';
end $$;
