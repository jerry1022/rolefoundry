do $$
declare u uuid:=gen_random_uuid();other_user uuid:=gen_random_uuid();s jsonb;original jsonb;copy jsonb;next_form jsonb;child_id uuid;parent_id uuid;args jsonb;begin
 insert into auth.users(id,email) values(u,u::text||'@test.invalid'),(other_user,other_user::text||'@test.invalid');
 insert into public.profiles(user_id) values(u),(other_user);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 args:='{"locale":"en","level":"mid","weeklyHours":2,"roleContext":"Build a reliable retrieval assistant"}';
 original:=public.interview_create(args,'retake-parent-1');parent_id:=(original->>'id')::uuid;
 if original->>'question_form'<>'0' or original->>'retake_mode'<>'initial' or jsonb_array_length(original->'question_set')<>5 then raise exception 'missing initial snapshot';end if;
 original:=public.interview_save(parent_id,1,'{"project":"I compared a fixed baseline."}');
 -- Local-only completed fixture; report completion/consent is covered by lifecycle.sql.
 update public.interview_sessions set state='completed',report='{"feedback":{"reviews":[]},"plan":[]}',
 custom_questions='{"project":{"prompt":"A frozen custom project question","quote":"retrieval assistant","hint":"Define the problem"}}',
 coaching='{"project":{"prompt":"A previous answer-specific follow-up","quote":"fixed baseline","hint":"Name the metric"}}' where interview_sessions.id=parent_id;
 original:=public.interview_find(parent_id);
 s:=public.interview_create(args||jsonb_build_object('retakeOf',parent_id,'retakeMode','alternate'),'retake-alternate-1');child_id:=(s->>'id')::uuid;
 if s->>'question_form'<>'1' or s->>'retake_mode'<>'alternate' or s->>'retake_of'<>parent_id::text or s->'question_set'=original->'question_set'
 or s->'answers'<>'{}'::jsonb or s->'coaching'<>'{}'::jsonb or s->'practice'<>'{}'::jsonb or s->'custom_questions'<>'{}'::jsonb then raise exception 'alternate session not isolated';end if;
 if public.interview_create(args||jsonb_build_object('retakeOf',parent_id,'retakeMode','alternate'),'retake-alternate-1')->>'id'<>child_id::text then raise exception 'retake not idempotent';end if;
 begin perform public.interview_create(args||jsonb_build_object('retakeOf',parent_id,'retakeMode','same'),'retake-alternate-1');raise exception 'mode replay accepted';exception when others then if sqlerrm<>'RF_CONFLICT' then raise;end if;end;
 copy:=public.interview_create(args||jsonb_build_object('retakeOf',parent_id,'retakeMode','same'),'retake-same-1');
 if copy->>'question_form'<>'0' or copy->'question_set'<>original->'question_set' or copy->'custom_questions'<>original->'custom_questions' or copy->'coaching'<>'{}'::jsonb then raise exception 'core repeat did not preserve actual prompts';end if;
 if public.interview_find(parent_id)->'answers'<>original->'answers' then raise exception 'source answers modified';end if;
 begin perform public.interview_create((args||'{"locale":"ja"}')||jsonb_build_object('retakeOf',parent_id,'retakeMode','alternate'),'retake-bad-locale');raise exception 'locale changed';exception when others then if sqlerrm<>'RF_INVALID_INPUT' then raise;end if;end;
 begin perform public.interview_create(args||jsonb_build_object('retakeOf',child_id,'retakeMode','alternate'),'retake-active-source');raise exception 'active source accepted';exception when others then if sqlerrm<>'RF_NOT_FOUND' then raise;end if;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',other_user,'role','authenticated')::text,true);
 begin perform public.interview_create(args||jsonb_build_object('retakeOf',parent_id,'retakeMode','alternate'),'retake-foreign-source');raise exception 'foreign source accepted';exception when others then if sqlerrm<>'RF_NOT_FOUND' then raise;end if;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 update public.interview_sessions set state='completed',report='{"feedback":{"reviews":[]},"plan":[]}' where interview_sessions.id=child_id;
 next_form:=public.interview_create(args||jsonb_build_object('retakeOf',child_id,'retakeMode','alternate'),'retake-alternate-2');
 if next_form->>'question_form'<>'2' then raise exception 'second alternate not selected';end if;
 update public.interview_sessions set state='completed',report='{"feedback":{"reviews":[]},"plan":[]}' where interview_sessions.id=(next_form->>'id')::uuid;
 next_form:=public.interview_create(args||jsonb_build_object('retakeOf',next_form->>'id','retakeMode','alternate'),'retake-alternate-3');
 if next_form->>'question_form'<>'0' then raise exception 'question bank did not cycle';end if;
 update public.interview_question_sets set questions=jsonb_set(questions,'{0,prompt}','"A future registry edit must not change the stored transcript"') where locale='en' and form=0;
 if public.interview_find(parent_id)->'question_set'<>original->'question_set' then raise exception 'question snapshot changed';end if;
 if not(public.account_export_snapshot(u)->'interviews' @> jsonb_build_array(jsonb_build_object('id',parent_id,'question_set',original->'question_set'))) then raise exception 'snapshot missing from account export';end if;
 if has_table_privilege('authenticated','public.interview_question_sets','insert') or has_table_privilege('anon','public.interview_question_sets','select') then raise exception 'question bank permissions too broad';end if;
 raise notice 'PASS: retake ownership, cycling, repeat prompts, immutable snapshots, replay and export';
end $$;
