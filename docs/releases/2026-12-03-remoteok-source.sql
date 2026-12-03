-- Operator prepares a reviewed public source; no fake owner, task or publication.
-- Activate only after compatible adapter code and deployment definitions are installed.
do $release$
declare m jsonb:=$remoteok_manifest${"reviewedAt":"2026-12-03T15:34:14.705Z","documentationUrl":"https://remoteok.com/faq","termsUrl":"https://remoteok.com/api","termsSha256":"1701b2025cb4100e9e0e930f9fb4b8627351583d36184361c3a60fe6c5dba6af","feed":{"id":"remoteok-public","kind":"jobs","format":"json","url":"https://remoteok.com/api","allowedHosts":["remoteok.com"],"adapter":"remoteok"},"feedRevision":"48dfd12e86ec3e45390af6d925034c55de440277c738466487adef4a740d3f08","source":{"id":"6f690df3-84f4-4b57-b632-4ff33eeec168","name":"Remote OK","publisher":"Remote OK","allowedHosts":["remoteok.com"],"authorizationBasis":"Public feed aggregation described at https://remoteok.com/faq and subject to the live API notice at https://remoteok.com/api, reviewed 2026-12-03. Preserve named Remote OK attribution and a follow link to each canonical listing; do not use its logo. The parser pins the reviewed notice SHA-256 and blocks changed terms.","rightsSummary":"Source: Remote OK. Public-feed listings link to the canonical Remote OK posting with source credit. No Remote OK logo is used. Check the original posting for current details and application instructions."},"policy":{"intervalMinutes":60,"uploadsEnabled":false,"allowClosure":false,"autoPublish":false,"closeMissing":false,"enabled":false,"ownerRequired":true},"liveProbe":{"listed":100,"complete":false,"reader":"SafeFeedReader with real DNS/TLS and response limits"}}$remoteok_manifest$::jsonb;src uuid;created boolean;
begin
 perform pg_advisory_xact_lock(hashtextextended('catalog:write',0));
 src:=(m->'source'->>'id')::uuid;
 insert into public.sources(id,kind,name,publisher,authorization_basis,rights_summary,allowed_hosts,permitted_fields,is_demo)
 values(src,'jobs','Remote OK','Remote OK',m->'source'->>'authorizationBasis',m->'source'->>'rightsSummary',array['remoteok.com'],array['title','company','track','specialization','location','workplace','level','salary','summary','responsibilities','requirements','conditions'],false) on conflict(id) do nothing;
 created:=found;
 if not exists(select 1 from public.sources where id=src and kind='jobs' and name='Remote OK' and publisher='Remote OK' and status='active' and not is_demo and allowed_hosts=array['remoteok.com'] and authorization_basis=m->'source'->>'authorizationBasis') then raise exception 'RF_CONFLICT';end if;
 insert into public.ingestion_settings(source_id,uploads_enabled,allow_closure) values(src,false,false) on conflict do nothing;
 insert into public.ingestion_feed_settings(source_id,feed_id,feed_revision,enabled,interval_seconds,owner_id,auto_publish,close_missing)
 values(src,m->'feed'->>'id',m->>'feedRevision',false,3600,null,false,false) on conflict do nothing;
 if not exists(select 1 from public.ingestion_feed_settings where source_id=src and feed_id=m->'feed'->>'id' and feed_revision=m->>'feedRevision') then raise exception 'RF_CONFLICT';end if;
 if created then
  perform public.catalog_touch(null,'source.operator_prepared',src);
  insert into public.ingestion_audit(resource_id,action) values(src,'source.operator_prepared');
 end if;
end $release$;
select s.name,f.enabled,(f.owner_id is not null) as owner_bound,f.auto_publish,f.close_missing from public.sources s join public.ingestion_feed_settings f on f.source_id=s.id where s.id='6f690df3-84f4-4b57-b632-4ff33eeec168';
