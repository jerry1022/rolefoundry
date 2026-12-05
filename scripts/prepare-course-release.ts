import { readFile, writeFile, mkdir } from "node:fs/promises";
import { z } from "zod";
import { courseDraftSchema, courseFields } from "../src/modules/learning/model";
const manifestSchema = z.object({
  reviewedAt: z.iso.datetime(),
  reviewMethod: z.string().min(40),
  source: z.object({
    id: z.uuid(),
    name: z.string(),
    publisher: z.literal("DeepLearning.AI"),
    authorizationBasis: z.string().min(40),
    rightsSummary: z.string().min(40),
  }),
  courses: z
    .array(
      z.object({
        proof: z.object({
          url: z.url(),
          status: z.literal(200),
          observedAt: z.iso.datetime(),
          pageSha256: z.string().regex(/^[a-f0-9]{64}$/),
        }),
        course: courseDraftSchema,
      }),
    )
    .min(1)
    .max(100),
});
const [manifestPath = "data/courses/deeplearning-ai-2026-12-03.json", ...extraPaths] =
  process.argv.slice(2).filter((argument) => argument !== "--check");
if (extraPaths.length || manifestPath.startsWith("-"))
  throw Error("Usage: prepare-course-release.ts [manifest-path] [--check]");
const manifest = manifestSchema.parse(JSON.parse(await readFile(manifestPath, "utf8")));
const keys = new Set<string>(),
  urls = new Set<string>();
for (const { course, proof } of manifest.courses) {
  const url = new URL(course.url);
  if (
    course.sourceId !== manifest.source.id ||
    course.providerId !== "deeplearning-ai" ||
    url.hostname !== "www.deeplearning.ai" ||
    !/^\/(courses|short-courses|specializations)\/[^/]+\/?$/.test(url.pathname) ||
    url.search ||
    url.hash ||
    proof.url !== course.url ||
    keys.has(course.key) ||
    urls.has(course.url)
  )
    throw Error("Course release identity is invalid or duplicated.");
  keys.add(course.key);
  urls.add(course.url);
}
if (process.argv.includes("--check")) {
  console.log(
    `Validated ${keys.size} reviewed course records and provenance shapes; no live access check or publication performed.`,
  );
} else {
  if (
    manifest.courses.some(
      ({ proof }) =>
        Date.now() - Date.parse(proof.observedAt) > 86400000 ||
        Date.parse(proof.observedAt) > Date.now() + 300000,
    )
  )
    throw Error("Refresh official-page evidence before preparing a live content release.");
  const payload = JSON.stringify(manifest);
  if (payload.includes("$reviewed_courses$")) throw Error("Invalid content delimiter.");
  const fields = courseFields.map((f) => `'${f}'`).join(",");
  const sql = `-- Operator content release. Null audit actor means operator SQL, never a forged member/admin.
do $release$
declare manifest jsonb:=$reviewed_courses$${payload}$reviewed_courses$::jsonb;
 item jsonb;meta jsonb;source_id uuid;course_id uuid;existing jsonb;review_time timestamptz;
begin
 perform pg_advisory_xact_lock(hashtextextended('catalog:write',0));
 perform pg_advisory_xact_lock_shared(hashtextextended('dictionary:write',0));
 perform pg_advisory_xact_lock(hashtextextended('courses:write',0));
 source_id:=(manifest->'source'->>'id')::uuid;
 update public.course_providers set path_prefixes=array(select distinct p from unnest(path_prefixes||array['/specializations/']) p) where id='deeplearning-ai';
 insert into public.sources(id,kind,name,publisher,authorization_basis,rights_summary,allowed_hosts,permitted_fields,is_demo)
 values(source_id,'courses',manifest->'source'->>'name','DeepLearning.AI',manifest->'source'->>'authorizationBasis',manifest->'source'->>'rightsSummary',array['www.deeplearning.ai'],array[${fields}],false) on conflict(id) do nothing;
 if not exists(select 1 from public.sources where id=source_id and kind='courses' and status='active' and not is_demo
 and name=manifest->'source'->>'name' and publisher='DeepLearning.AI'
 and authorization_basis=manifest->'source'->>'authorizationBasis' and rights_summary=manifest->'source'->>'rightsSummary'
 and allowed_hosts=array['www.deeplearning.ai'] and permitted_fields=array[${fields}]) then raise exception 'RF_CONFLICT';end if;
 insert into public.course_source_providers values(source_id,'deeplearning-ai') on conflict do nothing;
 for item in select value from jsonb_array_elements(manifest->'courses') loop
  meta:=item->'course';review_time:=(item->'proof'->>'observedAt')::timestamptz;
  perform public.learning_validate_course(meta);
  select c.id,v.metadata into course_id,existing from public.courses c join public.course_versions v on v.course_id=c.id and v.version=c.current_version
  where c.provider_id='deeplearning-ai' and c.canonical_key=meta->>'key';
  if found then
   if existing<>meta then raise exception 'RF_CONFLICT';end if;
   continue;
  end if;
  insert into public.courses(provider_id,canonical_key) values('deeplearning-ai',meta->>'key') returning id into course_id;
  perform public.learning_write_course_version(course_id,1,meta);
  update public.courses set stage='review',revision=revision+1 where id=course_id;
  perform public.learning_catalog_touch(null,'course.review',course_id,'Operator-assisted factual reference review; official page SHA256 '||(item->'proof'->>'pageSha256')||'. Skill mapping and practice are independent editorial guidance.');
  update public.courses set published_version=1,stage='published',availability='available',last_reviewed_at=review_time,revision=revision+1 where id=course_id;
  perform public.learning_catalog_touch(null,'course.publish',course_id,'Operator content release; public official reference checked at '||review_time::text||'. No lesson content, provider endorsement or enrollment guarantee.');
 end loop;
end $release$;
select count(*) as released_courses from public.courses c join public.course_versions v on v.course_id=c.id and v.version=c.published_version where v.source_id='${manifest.source.id}' and public.learning_course_visible(c.id);
`;
  await mkdir(".local", { recursive: true });
  await writeFile(".local/reviewed-course-release.sql", sql, { mode: 0o600 });
  console.log(
    `Prepared atomic, idempotent operator release for ${keys.size} courses in .local/reviewed-course-release.sql. No database changed.`,
  );
}
