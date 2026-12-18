# Public course discovery from job preparation

`/courses/` is an anonymous resource catalog built from the existing reviewed course API. It reads only public courses and the skill dictionary. It does not load a profile, private progress, learning plans, applications or an identity session. Existing signed-in planning and progress remain at `/learning/`.

The JD preparation preview links up to five distinct detected skill topics to `/courses/?skill=<public-skill-id>`. These are optional topic resources, not a skills assessment or a claim that the user lacks a skill. Links open a separate tab so the current private or anonymous draft remains in place. Only a public dictionary identifier goes into the URL; no JD, resume, contact, private record ID or application state is included. No AI request, task or progress mutation is triggered.

The course catalog accepts shareable skill, difficulty and time filters. Time choices cover
an independent exercise of up to 30 minutes or a full course of up to two or six hours.
Full-course filters use the official duration or, when absent, the editorial estimate.
Courses with unknown full durations can still appear when their exercise fits.
Time, skill, difficulty and keywords are combined before pagination.
Duplicate or invalid supported parameters show a recovery message and the unfiltered
catalog. Unknown extra parameters are omitted from the API request.

The public catalog and private learning workspace offer three career tracks with an
independent project idea for each. Selecting a topic opens the matching reviewed
resources using the same shareable skill filter. Course content stays on the provider's site.

From a skill-filtered catalog or an available reviewed course card, choose
**Find roles requiring** to open the public job catalog with that skill selected.
The shared URL carries the public dictionary ID. Job search matches mandatory
requirements on the published version before it counts or pages the results.

The public page is excluded from static demo exports, and the connected sitemap includes only its canonical path. This change does not establish external indexing, provider availability, course completion or employment outcomes. A link check may be blocked by the provider even when a person can open its page.

## Validation

- Unit cases validate URL admission and exclusions.
- Real-stack browser cases verify anonymous filtered resources, zero private API requests or writes, Chinese/Japanese mobile rendering, accessibility and invalid-filter recovery.
- A real popup test follows a JD topic to the matching resource filter while retaining the original draft.
- Localized homepage fallbacks include a normal catalog link, so visitors without JavaScript can leave the streamed loading placeholder and browse the existing server-rendered catalog.

A public non-demo role also offers a course section. Expanding it checks up to three
distinct mandatory skill tags and up to three explicit topics from the published
requirements. Explicit topics cover tools and practices such as PyTorch, voice agents,
agent memory and retrieval ranking. Mandatory matches come first, and a course tied to
a preferred requirement is labeled as such. Requests use public skill identifiers or
fixed course search terms. Each exercise link pins the published job, requirement and
course version. Warm-up rechecks the versions and the original match before showing the
exercise and completion criteria.

## Prompt engineering practice

The reviewed [ChatGPT Prompt Engineering for Developers](https://www.deeplearning.ai/courses/chatgpt-prompt-eng)
entry and explicit prompt engineering requirements link to `/courses/prompt-benchmark/`.
The exercise uses ten original fictional support tickets and three authored prediction sets.
The decision rule prioritizes catching blocked users, then overall accuracy. No model is
called. Visitors can download the unlabeled cases, test their own prompt elsewhere and
compare ten labels locally. Only the selected variant's private explanation and test plan
join the scores in the text download. Drafts clear when the visitor leaves.

A public role link carries only its public ID, version and requirement index. The page
rechecks the published text before showing job context or linking to a focused warm-up.
Pasted descriptions open the same practice route without query parameters.

## From a saved course to a job interview

Open the browser shortlist on the public courses page and select **Compare courses with public jobs**. The comparison requests up to 50 published jobs. It excludes demo entries, duplicates, expired or unusable sources and known missing employer listings. The location field narrows this sample locally. Counts describe mandatory skill tags in the sample. They cannot establish whether someone is qualified or whether a posting is still open.

**Plan one practice session for a job** compares subsets of up to six reviewed courses. It maximizes distinct mandatory tags, then minimizes exercise minutes and the number of exercises. Course study and prerequisites are separate. A saved exercise can have several practice links but counts only once toward time. Check untagged conditions such as work authorization and required experience separately. The text download includes the selected public job, exercises, matching links and any additional skills to investigate.

For supported DeepLearning.AI course URLs, expand **Practice outcome** to preview an original RoleFoundry interview follow-up. On the warm-up page, accept the public job when prompted and use **Rehearse the course follow-up aloud**. This changes the spoken question only. The written draft stays with its original question. A recording retains its question when switching back. The follow-up also appears in the session download. These prompts are separate from reviewed course translations and provider materials.

## Choose a course for a job opening

On the public courses page, expand **Choose a course for a job opening** to request the first 50 public jobs in newest order. The picker excludes demo, expired and known removed openings. A matching job ID and version saved in this browser moves an eligible result to the top. The selection and list of saved jobs stay in the browser. The source recency label refers to a previous check. Review the original posting before applying.

Select a mandatory requirement to see its original wording. The picker offers explicit text topics and published skill tags separately. Only the selected fixed course query or skill goes to the public course catalog. An explicit topic requires a reviewed match to the official course path. A skill lookup requires the published tag on the course. No public match leaves the original requirement available for rehearsal. A failed lookup has a retry action.

The exercise link pins both public versions, the requirement index, and one named topic or skill. The warm-up checks the relationship again before using the course. A matching original workshop also links to the exercise for that requirement. None of these actions signs a visitor in, reports progress, or changes a skill tag.

### Practice marked requirements while comparing jobs

On a public comparison, choose **Mark requirements to revisit** and check an original requirement. Open **Practice a marked requirement** to choose one excerpt. Only opening this panel starts a course lookup for a mapped topic or skill. The picker retains the mandatory or preferred label and original index, including when the posting interleaves the two. Exercise and workshop links open in a separate tab. The comparison URL and ordinary notes exclude the visitor's selections. The separate marked-requirements file includes only selected requirements. Closing and clearing the selections removes the review panel.

## Follow jobs from a course guide

Open **Filter and follow jobs** on a course career guide and select **Employer posting
found in the past 7 days** to limit the examples to roles where the same source has
both a recent validation and a recent listed employer observation. Both checks use
the previous 168 hours at the time the directory was loaded. Confirm the current
status on the original listing before applying.

Select a required skill to carry these filters into job search, Radar or RSS.
A single-skill guide already has that skill selected. Clearing the filters restores
the course examples and leaves private interview notes untouched.

## Invite a study partner from a course guide

On a course career guide with two or more matching public openings, select
**Compare** for two or three jobs. Picks stay in page memory while you filter.
Open **Review picks** and **Invite a study partner · 20 min**. The invitation
includes the selected roles and relevant required skills, a comparison link,
a link to the portfolio exercise and the reviewed DeepLearning.AI course.
It suggests five minutes to pick a requirement, ten to explain how to test
the work and five to give feedback and choose a skill to review.

Review the text before copying it into a conversation. Filters and interview
drafts stay out of the invitation. Reloading clears the selection. If the
guide has no published translation for the active language, the exercise
link opens the English guide. The comparison retains the active language.
The fixed `course_study_invite` campaign distinguishes these referrals.
RoleFoundry analytics drops selection IDs, language and the exercise fragment.
The course link includes fixed referral parameters and omits job IDs.

## Find a course from employer demand

Open the skills directory in [English](https://rolefoundry.vercel.app/courses/by-skill/),
[Traditional Chinese](https://rolefoundry.vercel.app/courses/by-skill/zh-tw/)
or [Japanese](https://rolefoundry.vercel.app/courses/by-skill/ja/). Choose
an employer, a required skill or both. Optionally narrow the results to
listings observed on the employer’s website in the past seven days.
Select **Target job** to narrow the courses to a specific role. Each option
includes the published location when available. A filter change that excludes
the selected job clears it and shows a notice. Switching languages keeps it.

**Practice this requirement** opens a warm-up for the same requirement shown
on the course card. This link includes the public job and course versions,
requirement index, matched skill, optional lesson and language. It opens
in another tab so the directory stays available. Check the original wording
and choose **Use this role for practice** to start. Filters run in the page
and stay out of browser storage and provider referrals.

The directory matches reviewed DeepLearning.AI course skills against mandatory
tags on public openings whose source passed validation within seven days.
Each role counts once in the totals even if it matches several courses or skills.
Courses sort by distinct employer count, then job count and title. Only matching
courses appear. A skill match does not indicate employer endorsement.
The example link targets the original requirement on the published version.
Each course guide covers its broader set of public jobs and a portfolio exercise.
The duration shown here belongs to the exercise. The provider link uses the
fixed `skill_directory` campaign. Partial catalogs show a warning and pages
with missing, partial or empty results request no indexing.

On a recently verified public job, expand **Courses for required skills**.
When the skill results include a reviewed course guide, **See courses for
this job** opens the directory with that posting version selected.
**Copy all course matches for this job** shares the language and public job
version, leaving out skill and employer filters. The recipient sees the current
list for the same version. A missing version shows a notice and the general
directory. The job reference stays in the URL fragment. Analytics keeps the
fixed `role_courses` referral campaign and strips the fragment.

### Choose a project for a target job

Select a target job and expand **Pick one project for this job**. Set the
time available to build and optionally choose a course level. Projects that
fit appear in order of distinct matching skill tags, then shortest practice
time and course title. This covers tagged skills only. Confirm alternatives
in the original requirement. The time estimate excludes course study.

Opening this panel requests one public course by ID at a time. The request
excludes the selected job, filters and time budget. The preview shows the
published project and its completion criteria after verifying the course
version. If several tags match, choose **Skill to rehearse** to set the
requirement link and the focus of the project warm-up. Individual course
cards may offer a different, lesson-specific exercise. If the course version
changes, reload the directory before choosing again.

## Outbound course referrals

Public links to reviewed DeepLearning.AI courses use the same canonical URL
check as the guides. The provider can distinguish job pages (`role_learning`),
comparisons (`role_comparison`), public weekly plans (`weekly_study`),
practice (`course_practice`), and the role picker (`course_picker`).
The shortlist shares `course_catalog` with the catalog. Checklist links keep
`role_checklist`.

These links add only a fixed campaign, source `rolefoundry` and medium
`referral`. They do not include job IDs, skills, answers or user identifiers.
Existing queries and fragments stay intact. Saved plans and downloads keep
the original URL. These tags alone do not measure clicks in RoleFoundry.

## Sharing a skill across employers

Choose a required skill in the directory and leave the target job blank.
The copy action opens the same language and skill across all employers.
The shared URL omits employer, confirmation filter, job, and practice data.
With a target job selected the existing versioned job action takes precedence.

Only a single current skill ID is accepted in the fragment. Unrecognized
skills and extra fields return the reader to the full directory with a notice.
Analytics drops the fragment and retains the fixed `skill_courses` campaign.
Social previews use a 1200 × 630 image per language without live counts or
individual selections.
