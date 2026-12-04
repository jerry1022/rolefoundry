-- Keep the database allowlist and recorder aligned with the closed API registry.
alter table public.telemetry_http drop constraint telemetry_http_family_check;
alter table public.telemetry_http add constraint telemetry_http_family_check check(family in ('account.deletion','account.exports','admin.account-deletions','admin.assessments','admin.catalog','admin.courses','admin.imports','admin.operations','admin.skills','applications','assessments','bookmarks','courses','evidence','identity','interviews','jobs','learning-plans','learning-progress','matches','notifications','outcomes','profile','resume-downloads','resume-exports','resume-revisions','resume-versions','resumes','skills','tasks'));
create or replace function public.telemetry_record_http(p_family text,p_method text,p_status integer,p_duration_ms integer) returns void language plpgsql security definer set search_path='' as $$
declare v_upper integer;
begin
 if p_family is null or p_family not in ('account.deletion','account.exports','admin.account-deletions','admin.assessments','admin.catalog','admin.courses','admin.imports','admin.operations','admin.skills','applications','assessments','bookmarks','courses','evidence','identity','interviews','jobs','learning-plans','learning-progress','matches','notifications','outcomes','profile','resume-downloads','resume-exports','resume-revisions','resume-versions','resumes','skills','tasks') or p_method is null or p_method not in ('GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS','OTHER') or p_status is null or p_status not between 100 and 599 or p_duration_ms is null or p_duration_ms not between 0 and 300000 then raise exception 'RF_INVALID_INPUT';end if;
 select min(bound) into v_upper from unnest(array[5,10,25,50,100,250,500,1000,2500,5000,10000,30000,2147483647]) bound where bound>=p_duration_ms;
 insert into public.telemetry_http(family,method,status_class,upper_ms,samples,sum_ms) values(p_family,p_method,p_status/100,v_upper,1,p_duration_ms)
 on conflict(family,method,status_class,upper_ms) do update set samples=public.telemetry_http.samples+1,sum_ms=public.telemetry_http.sum_ms+excluded.sum_ms;
end $$;
