"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useI18n, msg } from "@/lib/i18n";
import { PageHeading } from "../ui/page-heading";
import { ApplicationError } from "@/modules/platform/errors";
import type { ProjectClient, PacketClient } from "@/modules/outcomes/ports";
import type { SkillClient } from "@/modules/skills/ports";
import type { ProfileClient } from "@/modules/profile/ports";
import type { CourseClient } from "@/modules/learning/ports";
import type { LearningCourse } from "@/modules/learning/model";
import { publicCoursePracticeHref, skillCoursesHref } from "@/modules/learning/course-links";
import { courseLessons, matchingCourseLesson } from "@/modules/learning/course-lessons";
import { roleCourses, studyCoursePreviewLimit } from "@/modules/learning/role-resources";
import type { SkillDictionary } from "@/modules/skills/model";
import type { ApplicationPacket } from "@/modules/outcomes/model";
import { preparePacket } from "@/modules/outcomes/planner";
import { preparationSkillMatcher } from "@/modules/outcomes/preparation-skills";
import {
  portfolioBrief,
  projectPracticeReturnFragment,
  type PortfolioProject,
  type ProjectEdit,
} from "@/modules/outcomes/projects";
import "./preparation.css";
import "./outcomes.css";
type Props = {
  client: ProjectClient;
  packets: PacketClient;
  skills: SkillClient;
  profile: ProfileClient;
  courses: CourseClient;
};
export function ProjectsScreen({ client, packets, skills, profile, courses }: Props) {
  const { t, locale } = useI18n();
  const [projects, setProjects] = useState<PortfolioProject[]>([]),
    [packetList, setPackets] = useState<ApplicationPacket[]>([]),
    [packetId, setPacket] = useState(""),
    [requirement, setRequirement] = useState("");
  const [dictionary, setDictionary] = useState<SkillDictionary | null>(null),
    [hours, setHours] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [selected, setSelected] = useState<string | null>(null);
  const [resources, setResources] = useState<LearningCourse[]>([]);
  const live = useRef(true),
    autoOpened = useRef(false),
    locked = useRef(false),
    generation = useRef(0),
    owner = useRef<string | null>(null),
    keys = useRef(new Map<string, string>());
  const clear = useCallback(() => {
    setProjects([]);
    setPackets([]);
    setPacket("");
    setRequirement("");
    setSelected(null);
    setResources([]);
    setHours(0);
    keys.current.clear();
  }, []);
  const fail = useCallback(
    (e: unknown) => {
      if (!live.current) return;
      if (e instanceof ApplicationError && [401, 403].includes(e.status)) {
        clear();
        owner.current = null;
      }
      setError(
        e instanceof ApplicationError
          ? e.message
          : msg("Preparation is unavailable. Your draft has not been submitted."),
      );
    },
    [clear],
  );
  const load = useCallback(async () => {
    if (locked.current) return;
    const stamp = ++generation.current;
    try {
      const page = await client.list();
      if (!live.current || stamp !== generation.current) return;
      if (owner.current && owner.current !== page.ownerId) clear();
      owner.current = page.ownerId;
      setProjects(page.data);
      const source = await packets.list();
      if (source.ownerId !== page.ownerId) {
        clear();
        throw new ApplicationError(
          "RF_UNAUTHORIZED",
          401,
          msg("Your account changed. Refresh the private tracker."),
        );
      }
      const preferences = await profile.read();
      if (live.current && stamp === generation.current) {
        setPackets(source.data);
        setHours(preferences.weeklyHours);
        if (!autoOpened.current) {
          autoOpened.current = true;
          const id = new URLSearchParams(location.search).get("record");
          if (page.data.some((item) => item.id === id)) setSelected(id);
        }
        setError("");
      }
    } catch (e) {
      if (stamp === generation.current) fail(e);
    }
  }, [client, packets, profile, clear, fail]);
  useEffect(() => {
    live.current = true;
    void skills
      .get()
      .then((d) => {
        if (live.current) setDictionary(d);
      })
      .catch(fail);
    void load();
    const focus = () => void load();
    window.addEventListener("focus", focus);
    return () => {
      live.current = false;
      generation.current++;
      window.removeEventListener("focus", focus);
    };
  }, [load, skills, fail]);
  const source = packetList.find((p) => p.id === packetId);
  const plan = source && dictionary ? preparePacket(source.input, source.resume, dictionary) : null;
  const gaps =
    plan?.requirements.filter(
      (r) =>
        !r.factIds.some((id) => plan.relevantFacts.find((f) => f.id === id)?.state === "completed"),
    ) ?? [];
  useEffect(() => {
    let active = true;
    setResources([]);
    if (dictionary && requirement) {
      const skill = preparationSkillMatcher(dictionary)(requirement, 1)[0];
      if (skill)
        void courses
          .list({ skill })
          .then((page) => {
            if (active)
              setResources(
                page.data
                  .filter((c) => !c.source.isDemo && c.availability === "available")
                  .slice(0, 3),
              );
          })
          .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [dictionary, requirement, courses]);
  async function run(task: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    generation.current++;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      fail(e);
    } finally {
      locked.current = false;
      if (live.current) setBusy(false);
    }
  }
  function accept(p: PortfolioProject) {
    if (p.ownerId !== owner.current) {
      clear();
      throw new ApplicationError(
        "RF_UNAUTHORIZED",
        401,
        msg("Your account changed. Refresh the private tracker."),
      );
    }
    setProjects((current) => [p, ...current.filter((x) => x.id !== p.id)]);
    setSelected(p.id);
  }
  const selectedProject = projects.find((p) => p.id === selected);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("record");
    if (id && selectedProject?.id === id)
      document.getElementById("portfolio-project-heading")?.focus();
  }, [selectedProject?.id]);
  return (
    <div className="preparation-workspace">
      <PageHeading
        eyebrow={t("Learning path")}
        title={t("Portfolio projects")}
        description={t(
          "Turn a target requirement into a small, reproducible piece of work with clear acceptance criteria.",
        )}
        action={
          <Link className="button secondary" href="/prepare/">
            {t("Application preparation")}
          </Link>
        }
      />
      <p className="notice">
        {t(
          "These are proposed projects, not completed work or proof of skill. Your progress is self-reported.",
        )}
      </p>
      {error && (
        <p role="alert" className="notice">
          {t(error)} <Link href="/account/">{t("Account & privacy")}</Link>
        </p>
      )}
      <div className="preparation-columns">
        <section className="panel">
          <h2>{t("Choose a preparation gap")}</h2>
          <label>
            {t("Saved preparation packets")}
            <select
              aria-label={t("Saved preparation packets")}
              disabled={busy}
              value={packetId}
              onChange={(e) => {
                setPacket(e.target.value);
                setRequirement("");
              }}
            >
              <option value="">{t("Choose a saved packet")}</option>
              {packetList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.input.title} · {p.input.company}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Requirement to demonstrate")}
            <select
              aria-label={t("Requirement to demonstrate")}
              disabled={busy}
              value={requirement}
              onChange={(e) => setRequirement(e.target.value)}
            >
              <option value="">{t("Choose an unlinked or unfinished requirement")}</option>
              {gaps.map((g, i) => (
                <option key={i} value={g.text}>
                  {g.text}
                </option>
              ))}
            </select>
          </label>
          <p>
            {t("Weekly time from your profile: {n} hours", { n: hours })}{" "}
            <Link href="/skills/">{t("My skill profile")}</Link>
          </p>
          {hours === 0 && (
            <p className="notice">
              {t("Set a positive weekly time budget in your profile before creating a project.")}
            </p>
          )}
          <button
            className="button primary"
            disabled={busy || !requirement || hours === 0}
            onClick={() =>
              void run(async () => {
                const input = { packetId, requirement, locale };
                const encoded = JSON.stringify(input),
                  key = keys.current.get(encoded) ?? crypto.randomUUID();
                keys.current.set(encoded, key);
                accept(await client.create(input, key));
              })
            }
          >
            {t("Create portfolio project")}
          </button>
          <h3>{t("Optional course support")}</h3>
          <p className="muted">
            {t(
              "Course time is separate from the project budget. Completing a course does not certify a skill.",
            )}
          </p>
          {resources.length ? (
            <ul>
              {resources.map((c) => (
                <li key={c.id}>
                  <a href={c.url} target="_blank" rel="noopener noreferrer">
                    {c.title}
                  </a>{" "}
                  · {c.providerName}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">
              {t("No reviewed course match is available for this selected excerpt.")}
            </p>
          )}
          <Link href="/learning/">{t("Learning path")}</Link>
        </section>
        <aside className="panel">
          <h2>{t("Saved portfolio projects")}</h2>
          <button className="button secondary" disabled={busy} onClick={() => void load()}>
            {t("Refresh")}
          </button>
          <ul className="preparation-saved">
            {projects.map((p) => (
              <li key={p.id}>
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => setSelected(p.id)}
                >
                  {p.title}
                  <span className="muted">{p.requirement}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
      {selectedProject && (
        <ProjectEditor
          key={selectedProject.id}
          project={selectedProject}
          busy={busy}
          courses={courses}
          skill={
            dictionary ? preparationSkillMatcher(dictionary)(selectedProject.requirement, 1)[0] : undefined
          }
          save={async (data) => {
            let ok = false;
            await run(async () => {
              accept(await client.edit(selectedProject.id, data));
              ok = true;
            });
            return ok;
          }}
          remove={() =>
            void run(async () => {
              await client.remove(selectedProject.id, selectedProject.revision);
              setProjects((current) => current.filter((p) => p.id !== selectedProject.id));
              setSelected(null);
            })
          }
        />
      )}
    </div>
  );
}
function ProjectCoursePractice({
  courses,
  skill,
  projectId,
}: {
  courses: CourseClient;
  skill: string;
  projectId: string;
}) {
  const { t } = useI18n();
  const [result, setResult] = useState<{ skill: string; data: LearningCourse[] }>();
  useEffect(() => {
    const request = new AbortController();
    void roleCourses(courses, skill, request.signal, studyCoursePreviewLimit).then(
      (data) => {
        if (!request.signal.aborted) setResult({ skill, data });
      },
      () => {
        if (!request.signal.aborted) setResult({ skill, data: [] });
      },
    );
    return () => request.abort();
  }, [courses, skill]);
  const resources = result?.skill === skill ? result.data : [];
  if (!resources.length) return null;
  const suggestions = resources
    .map((course) => ({ course, lesson: matchingCourseLesson(course.url, skill) }))
    .sort((a, b) => Number(Boolean(b.lesson)) - Number(Boolean(a.lesson)))
    .slice(0, 2);
  return (
    <section aria-label={t("Course practice for this project")}>
      <h3>{t("Course practice for this project")}</h3>
      <ul>
        {suggestions.map(({ course, lesson }) => {
          const practice = lesson ? courseLessons[lesson] : undefined;
          return (
            <li key={course.id}>
              <a href={course.url} target="_blank" rel="noopener noreferrer">
                {course.title}
              </a>
              {" · "}
              <Link
                href={`${publicCoursePracticeHref(course, undefined, lesson)}#${projectPracticeReturnFragment(projectId)}`}
                prefetch={false}
                target="_blank"
                rel="noopener noreferrer"
              >
                {practice
                  ? t("Practice {title} ({n} min)", { title: practice.title, n: practice.minutes })
                  : t("Open the course exercise")}
                <span className="sr-only">
                  {" "}
                  · {course.title} · {t("Opens in a new tab")}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href={skillCoursesHref(skill)} target="_blank" rel="noopener noreferrer">
        {t("Browse courses for this skill")}
        <span className="sr-only"> · {t("Opens in a new tab")}</span>
      </Link>
    </section>
  );
}

function ProjectEditor({
  project,
  busy,
  courses,
  skill,
  save,
  remove,
}: {
  project: PortfolioProject;
  busy: boolean;
  courses: CourseClient;
  skill?: string;
  save: (data: ProjectEdit) => Promise<boolean>;
  remove: () => void;
}) {
  const { t } = useI18n();
  const brief = portfolioBrief(project);
  const initial = () => ({
    expectedRevision: project.revision,
    completed: project.completed,
    evidenceUrl: project.evidenceUrl,
    note: project.note,
  });
  const [draft, setDraft] = useState<ProjectEdit>(initial),
    [dirty, setDirty] = useState(false),
    [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!dirty) setDraft(initial());
  }, [project.revision, dirty]);
  const change = (p: Partial<ProjectEdit>) => {
    setDirty(true);
    setDraft((current) => ({ ...current, ...p }));
  };
  function download() {
    const url = URL.createObjectURL(
      new Blob([brief.readme], { type: "text/markdown;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "README.md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="panel preparation-result">
      <h2 id="portfolio-project-heading" tabIndex={-1}>
        {brief.title}
      </h2>
      <blockquote>{project.requirement}</blockquote>
      <p>{brief.scope}</p>
      <p>{t("Two-week project budget: {n} minutes", { n: brief.totalMinutes })}</p>
      {skill && <ProjectCoursePractice courses={courses} skill={skill} projectId={project.id} />}
      {draft.expectedRevision !== project.revision && (
        <p className="notice">
          {t("This record changed. Your unsaved draft is retained.")}{" "}
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => {
              setDraft(initial());
              setDirty(false);
            }}
          >
            {t("Load latest saved fields")}
          </button>
        </p>
      )}
      <fieldset disabled={busy}>
        <legend>{t("Acceptance criteria and progress")}</legend>
        {brief.steps.map((step) => (
          <label className="preparation-check" key={step.id}>
            <input
              type="checkbox"
              checked={draft.completed.includes(step.id)}
              onChange={(e) =>
                change({
                  completed: e.target.checked
                    ? [...draft.completed, step.id]
                    : draft.completed.filter((id) => id !== step.id),
                })
              }
            />
            <span>
              {step.text} <small>({step.minutes} min)</small>
            </span>
          </label>
        ))}
      </fieldset>
      <label>
        {t("Evidence URL (optional)")}
        <input
          type="url"
          maxLength={2048}
          placeholder="https://"
          value={draft.evidenceUrl ?? ""}
          disabled={busy}
          onChange={(e) => change({ evidenceUrl: e.target.value || null })}
        />
      </label>
      <label>
        {t("Project observations")}
        <textarea
          aria-label={t("Project observations")}
          rows={5}
          maxLength={2000}
          value={draft.note}
          disabled={busy}
          onChange={(e) => change({ note: e.target.value })}
        />
      </label>
      <p className="muted">
        {t("Saving a URL records your reference; it does not verify the project or publish it.")}{" "}
        {t("Updating shared project evidence or progress revokes its existing share links.")}
      </p>
      <div className="button-row">
        <button
          className="button primary"
          disabled={busy || draft.expectedRevision !== project.revision}
          onClick={async () => {
            if (await save(draft)) setDirty(false);
          }}
        >
          {t("Save project progress")}
        </button>
        <button className="button secondary" onClick={download}>
          {t("Download README scaffold")}
        </button>
        <button className="button secondary" disabled={busy} onClick={() => setConfirm(true)}>
          {t("Delete project")}
        </button>
      </div>
      {confirm && (
        <div className="notice">
          <p>{t("Delete this private project and its progress?")}</p>
          <button className="button primary" disabled={busy} onClick={remove}>
            {t("Confirm deletion")}
          </button>
          <button className="button secondary" onClick={() => setConfirm(false)}>
            {t("Cancel")}
          </button>
        </div>
      )}
    </section>
  );
}
