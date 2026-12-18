<div align="center">

<img src="public/icon.svg" width="72" height="72" alt="RoleFoundry logo" />

# RoleFoundry

### Turn AI skills into your next role.

An open-source career workspace that connects **AI jobs → skill evidence → learning → your next move**.

[![CI](https://github.com/jerry1022/rolefoundry/actions/workflows/ci.yml/badge.svg)](https://github.com/jerry1022/rolefoundry/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-214f42.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-202f29?logo=nextdotjs)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-547b63?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[Open RoleFoundry](https://rolefoundry.vercel.app/) · [Browse the static demo](https://jerry1022.github.io/rolefoundry/) · [Read the architecture](docs/HLD.md) · [Contribute](CONTRIBUTING.md)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fjerry1022%2Frolefoundry&project-name=rolefoundry&repository-name=rolefoundry)

</div>

**Looking for companies that need your skills?** [Browse AI jobs by employer](https://rolefoundry.vercel.app/jobs/companies/?utm_source=github&utm_medium=referral&utm_campaign=company_skills), compare required skills across companies and practice for a specific opening with a DeepLearning.AI course. Follow employers in this browser to spot new jobs on your next visit.

**Can you spot a misleading conversion rate?** [Try it in your browser](https://rolefoundry.vercel.app/courses/portfolio-labs/#lab=data-analytics-science) or [browse ten AI portfolio projects in three languages](examples/portfolio-labs/). Each includes a small dataset, a Python notebook and a related DeepLearning.AI course.

**Unsure which AI job to search for?** Choose two tasks to find a career guide with a portfolio project, practice question and a course. Try the role finder in [English](https://rolefoundry.vercel.app/courses/role-finder/), [Traditional Chinese](https://rolefoundry.vercel.app/courses/role-finder/zh-tw/) or [Japanese](https://rolefoundry.vercel.app/courses/role-finder/ja/).

## Take a one-minute AI interview

Choose a first step, read the reasoning behind each answer, then practice explaining your decision. No account needed.

| Interview question | Try it in your language | Study on DeepLearning.AI |
| --- | --- | --- |
| The citation is right. Why is the answer wrong? | [English](https://rolefoundry.vercel.app/courses/challenges/rag-citations/) · [Traditional Chinese](https://rolefoundry.vercel.app/courses/challenges/rag-citations/zh-tw/) · [Japanese](https://rolefoundry.vercel.app/courses/challenges/rag-citations/ja/) | [Advanced RAG](https://www.deeplearning.ai/courses/building-evaluating-advanced-rag?utm_source=rolefoundry&utm_medium=referral&utm_campaign=github_readme&utm_content=rag-citations) |
| Five examples pass. Is the prompt ready? | [English](https://rolefoundry.vercel.app/courses/challenges/prompt-testing/) · [Traditional Chinese](https://rolefoundry.vercel.app/courses/challenges/prompt-testing/zh-tw/) · [Japanese](https://rolefoundry.vercel.app/courses/challenges/prompt-testing/ja/) | [Prompt engineering](https://www.deeplearning.ai/courses/chatgpt-prompt-eng?utm_source=rolefoundry&utm_medium=referral&utm_campaign=github_readme&utm_content=prompt-testing) |
| Throughput doubles. Would you ship? | [English](https://rolefoundry.vercel.app/courses/challenges/llm-latency/) · [Traditional Chinese](https://rolefoundry.vercel.app/courses/challenges/llm-latency/zh-tw/) · [Japanese](https://rolefoundry.vercel.app/courses/challenges/llm-latency/ja/) | [Efficient inference](https://www.deeplearning.ai/courses/fast-and-efficient-llm-inference-with-vllm?utm_source=rolefoundry&utm_medium=referral&utm_campaign=github_readme&utm_content=llm-latency) |

**Where could you use Agentic AI?** Compare real job requirements, build a two-step workflow and practice explaining a failed test. Open the course guide in [English](https://rolefoundry.vercel.app/courses/jobs/agentic-ai/?utm_source=github&utm_medium=referral&utm_campaign=course_jobs), [Traditional Chinese](https://rolefoundry.vercel.app/courses/jobs/agentic-ai/zh-tw/?utm_source=github&utm_medium=referral&utm_campaign=course_jobs) or [Japanese](https://rolefoundry.vercel.app/courses/jobs/agentic-ai/ja/?utm_source=github&utm_medium=referral&utm_campaign=course_jobs).

**Teaching a group?** Open the [ten-case workshop](examples/portfolio-labs/README.md#run-a-study-group) for timed slides, printable handouts and QR links to the exercises.

**Practicing with a friend?** Pick the same question, answer independently and compare what evidence would change your minds. The questions are original RoleFoundry exercises. Course links open on DeepLearning.AI.

**Rather start with the lesson?** Open a [study trail](https://rolefoundry.vercel.app/courses/trails/): one DeepLearning.AI lesson, then an original question back on RoleFoundry. Also in [Traditional Chinese](https://rolefoundry.vercel.app/courses/trails/zh-tw/) and [Japanese](https://rolefoundry.vercel.app/courses/trails/ja/).

![RoleFoundry public homepage](docs/assets/dashboard.png)

<details>
<summary>Published roles in Traditional Chinese and the dark theme</summary>

![Role discovery in the dark theme and Traditional Chinese](docs/assets/jobs-zh-dark.png)

</details>

## A job board gives you a list. A career workspace gives you a next step.

Finding an interesting AI role is only the beginning. RoleFoundry helps you connect the requirements to your experience, notice where evidence is missing, and choose a useful course or practice task instead of collecting endless playlists.

**Discover a role. Understand the gap. Build something that proves progress.**

## Start with a real role

1. [Browse published openings](https://rolefoundry.vercel.app/jobs/), inspect the original source and check location, work authorization and salary disclosure.
2. Open a role to preview an [application preparation draft](https://rolefoundry.vercel.app/prepare/) or try a [guest interview warmup](https://rolefoundry.vercel.app/warmup/).
3. [Search reviewed course resources](https://rolefoundry.vercel.app/courses/) by title, topic or skill, then choose a practical example to build.
4. [Request workspace access](https://rolefoundry.vercel.app/request-access/) to keep private evidence, application records and interview practice after invitation and email verification.

Public browsing and guest previews work without an account. Private work requires sign-in.
AI reports and coaching additionally require the current purpose consent, an approved
deployment route and available allowance. You choose when to save, publish or send anything.

## Run the local demo

Requires **Node.js 24+**. No API key, account or database needed.

```bash
git clone https://github.com/jerry1022/rolefoundry.git
cd rolefoundry
npm ci
npm run dev
```

Open [localhost:3000](http://127.0.0.1:3000).

1. Explore a role and save it to your shortlist.
2. Adjust your skills, then try a three-question scenario check.
3. Choose a target role and explore relevant DeepLearning.AI resources.
4. Edit a sample resume and add a role to your application board.

Changes stay in your browser. Reset them from **Catalog studio**.

## What you can explore today

| Workspace | Behavior in a configured deployment |
| --- | --- |
| **Overview** | Recommended sample roles, growth snapshot and a next learning step |
| **Discover roles** | Ten specialization guides; optional published database catalog with source freshness, structured filters and private bookmarks; static fixtures remain clearly fictional |
| **Career command center** | Time-bounded next actions across application preparation, interview practice, evidence and learning |
| **Personal job radar** | Private search preferences and an explained shortlist with explicit salary/location uncertainty |
| **My skill profile** | Account-backed preferences, private claims/references and immutable history when configured; static demo remains local |
| **Skill check** | Private versioned attempts, autosaved answers, durable fixed-choice grading and scenario evidence when configured; twelve-question local demo retained |
| **Matching & gaps** | Private versioned reports, explicit conditions, cited evidence, stale/deletion guards and durable rule-based ranking when configured; local demo retained |
| **Learning path** | Optional reviewed database catalog, private two-week plans, prerequisites, practice references and owner progress; six-link local demo retained |
| **Course resources** | Anonymous full-catalog keyword search, combined skill/difficulty filters and shareable course-filter links |
| **Mock interview** | Private saved answers and retakes; opt-in role questions, answer-specific coaching, quote-linked reports and practice tasks through the configured AI gateway |
| **Application preparation** | JD preview, confirmed-evidence mapping, an editable cover-letter draft and a saved preparation checklist |
| **Resume studio** | Optional private PDF/DOCX sources, confirmed facts/claim histories, grounded order proposals, individual acceptance and fixed-version PDF exports; local demo retained |
| **Applications** | Optional private cycles, manual stages, fixed resume references, notes, UTC follow-ups and event history; local board retained |
| **Interview feedback & portfolio** | Owner-recorded feedback linked to practice, bounded portfolio project briefs and explicitly selected, revocable evidence sharing |
| **Catalog studio** | Optional administrator source/upload/feed/schedule/diff/publication workflows; fixture inspector and local reset retained |
| **Architecture** | An explorable overview of the planned service boundaries |
| **Skill dictionary** | Optional bilingual concepts, exact aliases, immutable snapshots, reviewed relations/merges and runtime skill choices |
| **Account & privacy** | Optional server-backed email OTP, invitations, consent, weekly allowance and admin controls; static demo stays local |

**English, Traditional Chinese and Japanese.** The interface and demo content follow the selected language ([localization](docs/LOCALIZATION.md)); the public home also has dedicated [Traditional Chinese](https://rolefoundry.vercel.app/zh-tw/) and [Japanese](https://rolefoundry.vercel.app/ja/) URLs. Published source content retains its source language unless a reviewed translation exists. Administrators can publish reviewed zh-TW translations of [jobs](docs/CATALOG_SETUP.md#reviewed-translations), [course notes](docs/LEARNING_SETUP.md#reviewed-course-translations) and [assessment questions](docs/ASSESSMENT_SETUP.md#reviewed-question-translations). Each translation is bound to one published version and audited, with an explicit fallback.

### Honest by default

The **static demo and default local demo use fictional employers, openings and salaries** stored in the browser. The connected site separately publishes reviewed source-governed role metadata and identifies demonstration records. Check each original opening and its source status before acting. Course summaries and skill mappings are independent editorial metadata; course availability and pricing belong to the provider. RoleFoundry is not affiliated with DeepLearning.AI.

The static demo has no connected authentication or private backend. Configured server deployments support [identity](docs/IDENTITY_SETUP.md) with Supabase Auth/PostgreSQL, invitations, consent and quotas; [private profile/evidence](docs/PROFILE_SETUP.md); a [source-governed catalog](docs/CATALOG_SETUP.md); [versioned skills](docs/SKILL_DICTIONARY_SETUP.md); [assessments](docs/ASSESSMENT_SETUP.md); [matching reports](docs/MATCHING_SETUP.md); [reviewed learning plans](docs/LEARNING_SETUP.md); [private resume workflows](docs/RESUME_SETUP.md); [manual application tracking](docs/APPLICATIONS_SETUP.md); and [authorized ingestion with publication review](docs/INGESTION_SETUP.md). New self-hosted instances start without enabled live feeds or AI routes. Optional model-assisted wording, ranking and interview feedback use the implemented gateway. Application submission remains manual. Completing a course does **not** verify a skill; overlap does **not** predict hiring. Use sample information in the static demo.

### Run the identity foundation locally

With Docker running:

```bash
npm run identity:start
npx supabase migration up
npm run identity:invite -- developer@example.test
npm run identity:dev
```

Open `http://127.0.0.1:3200/account/`; receive your code in local Mailpit at port 54324. No cloud credentials are required. See the [identity setup guide](docs/IDENTITY_SETUP.md) for administrator bootstrap, hosted settings and `npm run identity:test`.

### Continue module development

Follow the [numbered delivery plan and dependency rules](docs/MODULE_DEVELOPMENT.md). Modules 01–10 implement identity, private profiles, published jobs, versioned bilingual skills, assessments, matching, reviewed learning, private resume workflows, manual application tracking and authorized ingestion. The [persistent career journey](docs/PERSISTENT_JOURNEY.md) verifies the same account across assessed matching, reviewed learning, confirmed PDF export and manual tracking, including mobile reload, isolation and privacy deletion. Matching can optionally use [AI-assisted ordering of equally rated roles](docs/MATCHING_SETUP.md#optional-semantic-ordering) through module 11, with consent, allowance and a rules fallback. The resume studio can add owner-applied, fact-preserving [AI wording suggestions](docs/RESUME_SETUP.md#optional-ai-wording-suggestions). Module 10 adds [uploads, deployment-approved feeds, source schedules, administrator review forms, immutable previews and audited publication](docs/INGESTION_SETUP.md). Real metadata rights, matching hosted web/worker configuration and an owned deployment run remain release gates. The implemented [gateway](docs/AI_GATEWAY_SETUP.md) includes LunaRoute and OpenAI-compatible transport adapters, explicit routing policy, structured-output validation and `npm run gateway:eval`. Routes start disabled; a configured route still requires reviewed recipients, purpose consent and budgets. The hosted interview route uses LunaRoute. Fallback is an explicit policy choice rather than an automatic provider switch. The [design acceptance audit](docs/IMPLEMENTATION_AUDIT.md) and dated delivery checkpoints describe their own historical scope; current implementation and CI must establish a new release. Open PRs remain separate review gates.

[The consolidated administrator workspace](docs/ADMIN_WORKSPACE_SETUP.md) now combines existing skill/question/source editors, shared invitation/allowance/refund controls and minimized identity directories with task/deletion recovery. [Administrator task/worker diagnostics](docs/OPERATIONS_SETUP.md) provide audited metadata reads, task/event filters and pagination, queue/lease observations and real worker heartbeats in the private `/admin/` workspace. [Audited domain task recovery](docs/TASK_REPLAY_SETUP.md) now creates new attempts with current owner/input/source checks and preserves old history. Hosted/off-host restore operations and external alerts remain pending.

The administrator workspace also shows [AI usage and estimated spend](docs/AI_GATEWAY_SETUP.md#administrator-usage-report) from content-free gateway records. [Short-answer grading](docs/ASSESSMENT_SETUP.md#short-answer-calibration-not-enabled) exists only as a grounded grading core with a calibration gate (`npm run gateway:calibrate`); it grades no learner answers until live agreement passes.

[Private operations telemetry](docs/TELEMETRY_SETUP.md) adds bounded API observations, a separate authenticated OpenMetrics exporter and a local Prometheus → Alertmanager → owned receiver rehearsal with firing/resolved verification. Run `npm run metrics:local`, `npm run metrics:probe` or `npm run metrics:rehearse` after applying migrations. Hosted monitoring/notification ownership and provider spend remain release gates. [Opt-in course link observations](docs/COURSE_LINKS_SETUP.md) add an independent HEAD-only checker (`npm run courses:check:local`) that marks failing published links uncertain for human review.

[Private account data exports](docs/ACCOUNT_DATA_SETUP.md) now seal owner records and committed resume files into a temporary private ZIP through a real worker. Owners can download or remove their archives; source deletion/deactivation invalidates them and a resumable janitor removes files. [Self-service live account deletion](docs/ACCOUNT_DELETION_SETUP.md) now blocks access, drains private files and removes Auth/private records through persistent erasure tasks. Private receipts and audited administrator recovery survive sign-out and owner removal; a local isolated restore overlay now re-applies newer deletion markers.

A local database recovery rehearsal is available with `npm run recovery:local`; `npm run recovery:local -- --verify-failure-cleanup` verifies cleanup after an intentional restore failure. `npm run recovery:local -- --verify-deletion-replay` additionally proves post-backup deletion through isolated Auth/REST/Storage services and one byte-verified controlled PDF; `--verify-deletion-replay-failure` checks service cleanup. See [scope, verification and remaining Storage/hosted gates](docs/OPERATIONS_RECOVERY.md).

The local helper also enables the database catalog at `/jobs/`, initially empty. Follow [catalog setup](docs/CATALOG_SETUP.md) to review/publish permitted source records. With identity configured, sign in at `/account/` and visit `/skills/` for the private profile. Existing local data is imported only after preview and explicit approval. See [profile setup and API](docs/PROFILE_SETUP.md).

## Architecture that can grow with the product

```mermaid
flowchart LR
    UI[Next.js workspace] --> D[Typed domain modules]
    D --> F[Browser-local demo fixtures]
    D --> Ports[Repository and authorization ports]
    Ports --> DB[(Supabase identity, profile, catalog, assessment, matching, learning, resume and tracking adapters)]
    D --> Q[pgmq + independent Node grading/matching/learning/resume worker]
    Q --> AI[Configured AI Gateway]
    D --> Interview[Private interview service]
    Interview --> DB
    Interview --> AI
    DB -.-> S[Jobs ↔ skills ↔ evidence ↔ courses]
```

Today: **Next.js · React · TypeScript · Zod · Supabase Auth/PostgreSQL · CSS tokens · Lucide · Vitest · Playwright**.

The independent worker now consumes pgmq and executes fixed-choice grading, matching, learning plans, isolated resume workflows and authorized remote retrieval/catalog review planning with source schedules, leases, retries and atomic result publication. Run `npm run worker:local` alongside the configured web server; for assessment grading, author/review questions first using [assessment setup](docs/ASSESSMENT_SETUP.md). This scoring uses no external model or AI analysis allowance. Production extensions: **pgvector**. The [durable invalidation dispatcher](docs/INVALIDATION_SETUP.md) now consumes profile/dictionary events through domain-owned contracts and cancels obsolete queued matching, learning and resume-revision tasks. The [worker resource budgets](docs/WORKER_RESOURCE_SETUP.md) now independently bound document, remote-fetch and general handler execution per instance. Opt-in analyses reserve identity allowance and share provider concurrency slots and token budgets; hosted telemetry remains a deployment gate. Core profile, catalog, dictionary, assessment, matching, learning, resume, tracking, account-export and worker rules have no framework or database SDK dependency. The UI uses a replaceable client port, and request-scoped composition roots select adapters. [Architecture checks](scripts/check-boundaries.mjs) protect these boundaries. The architecture is a modular monolith, with explicit module ports rather than premature microservices.

```text
src/app/             Public entry points, private workspaces, domain API routes and layout
src/components/      Shared shell and interactive screens
src/lib/             Domain rules, schemas, fixtures and service ports
src/modules/identity Verified identity services and worker authorization guards
src/modules/profile  Domain schemas/ports/use cases, adapters and API composition
src/modules/skills   Bilingual dictionary, snapshots, alias/merge ports and adapters
src/modules/jobs     Published catalog, source policies and private bookmark ports/adapters
src/modules/assessment Private attempts, reviewed immutable questions and grading adapters
src/modules/matching Sealed inputs, source-grounded rules, private reports and deletion guards
src/modules/learning Reviewed courses, budgeted planner, private progress and replaceable gap adapter
src/modules/resume   Private sources, confirmed facts/claims, grounded revisions and fixed PDF exports
src/modules/tasks    Queue/handler ports, lease-aware engine and Supabase adapter
src/modules/platform Safe application errors and bounded HTTP helpers
src/modules/applications Private cycles, source snapshots, fixed resume links, event history and UTC follow-ups
src/modules/interview Private questions/answers, coaching, quote-linked reports and retakes
src/modules/outcomes  Preparation packets, outcomes, projects, evidence sharing and feedback
src/modules/ingestion Authorized uploads/approved feeds/source schedules, ATS job-board crawler and reviewed or opt-in automatic publication through replaceable ports
supabase/            Identity/profile/catalog/dictionary/assessment/matching/learning/resume/tracking migrations, owner RLS and local OTP templates
apps/worker/         Independent queue consumer and explicit dry-run example
docs/                HLD, 13 module designs, API, data model and deployment
tests/               Domain tests and browser journeys
.github/workflows/   CI and static demo deployment
```

## Design documentation

- [Configuration status, automatic local setup and hosted handoff](docs/CONFIGURATION.md)

- [Original AI career classifications and learning pathways](docs/CAREER_PATHS.md)

- [Integrated product plan](ai-career-platform-plan.md)
- [High-level design](docs/HLD.md)
- [All 13 detailed module designs](docs/design/README.md)
- [Implemented identity module and setup](docs/IDENTITY_SETUP.md)
- [Implemented profile/evidence module](docs/PROFILE_SETUP.md)
- [Published catalog, source governance and bookmarks](docs/CATALOG_SETUP.md)
- [Versioned bilingual skill dictionary](docs/SKILL_DICTIONARY_SETUP.md)
- [Private assessments and durable grading](docs/ASSESSMENT_SETUP.md)
- [Private matching and gap reports](docs/MATCHING_SETUP.md)
- [Reviewed courses, two-week plans and private progress](docs/LEARNING_SETUP.md)
- [Private resume sources, claim histories and fixed PDF exports](docs/RESUME_SETUP.md)
- [Private manual tracking, history and follow-ups](docs/APPLICATIONS_SETUP.md)
- [Ingestion upload/review workflow and remaining integration](docs/INGESTION_SETUP.md)
- [Complete design acceptance audit](docs/IMPLEMENTATION_AUDIT.md)
- [Incremental development and replaceable service boundaries](docs/MODULE_DEVELOPMENT.md)
- [Production API contract](docs/API.md) and [data model](docs/DATA_MODEL.md)
- [Career journey playbook](AI_CAREER_PLAN.md)
- [Deployment guide](docs/DEPLOYMENT.md) and [roadmap](docs/ROADMAP.md)

All documentation is in English. The initial production market is Taiwan: the workspace UI can switch between English, Traditional Chinese and Japanese (the English / Chinese / Japanese switch in the top bar), with locale-aware number, date and salary formatting. See [localization](docs/LOCALIZATION.md) for the translation workflow and `npm run i18n:check`.

## Development checks

```bash
npm run typecheck
npm test
npm run architecture:check
npm run i18n:check
npm run theme:check
npm run build
npx playwright install chromium
npm run test:e2e
npm run worker:demo
```

`worker:demo` validates only a dry-run contract. `npm run worker:local` consumes the real local queue; `npm run identity:test` verifies private assessment/matching/learning/resume APIs, actual worker handlers, lease/retry recovery and owner isolation. Browser tests cover discovery, bookmarks, assessment evidence, learning progress, resume export, the tracker, reset and mobile navigation.

## Deploy your own

**Vercel:** use the Deploy button or import this repository as a Next.js project. Keep the default build settings and leave `STATIC_EXPORT` and `NEXT_PUBLIC_BASE_PATH` unset. No credentials are required for the scaffold. Vercel Hobby is limited to personal/non-commercial usage within its quotas; future commercial operation and external services require an appropriate plan.

**Static hosting:** `NEXT_PUBLIC_BASE_PATH=/rolefoundry npm run build:pages` creates `out/` for a project-path deployment. Use an empty base path on a root domain. A GitHub Pages workflow is included.

**Docker:** `docker build -t rolefoundry .` then `docker run --rm -p 3000:3000 rolefoundry`.

See [deployment details](docs/DEPLOYMENT.md). The long-running worker uses `Dockerfile.worker` or `npm run worker:start` and is deployed separately from Vercel Functions; see [worker setup](docs/ASSESSMENT_SETUP.md).

The [AI mock interview design](docs/design/14-mock-interview.md) has an implemented private runtime at `/interviews/`: saved question/answer snapshots, role-specific questions, answer-dependent follow-ups, quote-linked feedback, focused retakes and practice tasks. Reviewed course recommendations use the available published learning catalog. Reports and coaching require an approved configured route, purpose consent and allowance. [Recorded interview feedback](docs/INTERVIEW_FEEDBACK_LOOP.md) can become linked practice without treating owner notes as verified employer feedback. These are preparation tools, not employer evaluations.

## Build the next chapter with us

The next milestones are authorized live source adapters, calibrated assessments, reviewed learning content, production operations and model-assisted fact-preserving wording. Contributions to accessibility, source quality, assessment calibration and Traditional Chinese localization are especially welcome.

Read [CONTRIBUTING](CONTRIBUTING.md), open a focused issue, or pick a clearly scoped improvement from the [roadmap](docs/ROADMAP.md). Please do not contribute scraped personal data, copied course content or fabricated job listings presented as live openings.

If this direction is useful to you, **star the repository** to follow its progress and share it with someone building their next chapter in AI.

## License

[MIT](LICENSE) © Jerry Huang. Third-party courses and brands remain the property of their owners. The software license does not grant rights to external course content or job listings.
