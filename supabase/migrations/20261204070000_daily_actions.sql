-- Read-only consuming projection: no private JD, original answer, feedback body or contact fields.
create function public.career_daily_snapshot() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();begin
 return jsonb_build_object(
 'ownerId',u,'weeklyHours',(public.profile_read()->>'weeklyHours')::integer,
 'packets',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',input->>'title','company',input->>'company','checked',checked,'updatedAt',updated_at) order by updated_at,id) from public.application_packets where user_id=u),'[]'::jsonb),
 'projects',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'title',a.input->>'title','completed',p.completed,'createdAt',p.created_at) order by p.created_at,p.id) from public.portfolio_projects p join public.application_packets a on a.id=p.packet_id and a.user_id=u where p.user_id=u),'[]'::jsonb),
 'feedback',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'reviewed',reviewed,'hasNextAnswer',length(btrim(next_answer))>0,'createdAt',created_at) order by created_at,id) from public.interview_feedback where user_id=u),'[]'::jsonb),
 'radar',jsonb_build_object('hasPreferences',exists(select 1 from public.job_radar_preferences where user_id=u and preferences is not null),'lastReviewedAt',(select last_reviewed_at from public.job_radar_preferences where user_id=u and preferences is not null))
 );
end $$;
revoke all on function public.career_daily_snapshot() from public,anon,authenticated,service_role;
grant execute on function public.career_daily_snapshot() to authenticated;
