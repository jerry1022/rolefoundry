import { spawnSync } from "node:child_process";
const args = process.argv.slice(2);
const value = (name) => args[args.indexOf(name) + 1];
const email = args.includes("--email") ? value("--email") : "";
const project = args.includes("--project") ? value("--project") : "";
if (
  !/^[^\s@']+@[^\s@']+\.[^\s@']+$/.test(email) ||
  !/^[a-z]{20}$/.test(project) ||
  args.includes("--apply") === args.includes("--check")
)
  throw Error("Supply --email, an explicit --project ref, and exactly one of --check or --apply.");
const target = email.toLowerCase().trim();
// No Auth writes: real sign-in and email verification must already have happened.
const predicate = `lower(u.email)='${target}' and u.email_confirmed_at is not null and u.last_sign_in_at is not null and p.status='active'`;
const check = `select jsonb_build_object('verifiedSignedInOwner',exists(select 1 from auth.users u join public.profiles p on p.user_id=u.id where ${predicate}),'alreadyAdmin',exists(select 1 from auth.users u join public.profiles p on p.user_id=u.id where ${predicate} and p.role='admin')) as owner_bootstrap`;
const apply = `do $$ declare owner_id uuid;begin
 perform pg_advisory_xact_lock(hashtextextended('identity:operator-bootstrap',0));
 select u.id into owner_id from auth.users u join public.profiles p on p.user_id=u.id where ${predicate};
 if owner_id is null then raise exception 'RF_NOT_READY: real verified owner sign-in is required';end if;
 if exists(select 1 from public.profiles where role='admin' and user_id<>owner_id) then raise exception 'RF_CONFLICT: an administrator already exists; use the normal administration flow';end if;
 perform pg_advisory_xact_lock(hashtextextended('identity:'||owner_id::text,0));
 update public.profiles set role='admin' where user_id=owner_id and status='active' and role<>'admin';
 if found then insert into public.identity_audit(subject_id,action,reason) values(owner_id,'role.bootstrap.operator','Trusted operator bootstrap after actual email-verified sign-in; no Auth confirmation or session was fabricated.');end if;
end $$;${check};`;
const command = [
  "db",
  "query",
  `--remote=${project}`,
  ...(args.includes("--check") ? ["--read-only"] : ["--yes", "--agent", "no"]),
  args.includes("--check") ? check : apply,
];
const result = spawnSync("node_modules/.bin/supabase", command, {
  encoding: "utf8",
  timeout: 30000,
});
if (result.status !== 0) {
  if (`${result.stdout}${result.stderr}`.includes("RF_NOT_READY"))
    throw Error(
      "No verified signed-in owner exists yet. Complete normal email OTP sign-in first; no account was changed.",
    );
  throw Error(
    "Hosted owner check/bootstrap failed. Review the selected project and existing administrator state; no secret output is printed.",
  );
}
process.stdout.write(result.stdout);
