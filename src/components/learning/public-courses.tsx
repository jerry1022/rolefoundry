"use client";
import { skillDirectoryHref } from "@/modules/learning/skill-directory";
import { directoryCopy } from "@/modules/learning/skill-directory-copy";
import { lazy, Suspense } from "react";
import { useDetailsOpen } from "../jobs/use-details-open";
import styles from "../jobs/opening-picker.module.css";
import Link from "next/link";
import { challengeHref, challenges } from "@/modules/learning/interview-challenges";
import { courseTrailIndexHref } from "@/modules/learning/course-trails";
import { useI18n } from "@/lib/i18n";
import { Timer, ArrowRight, BookOpen } from "lucide-react";
import quiz from "./challenge-invite.module.css";
import { PageHeading } from "../ui/page-heading";
import { CourseCatalog, CourseShortcuts } from "./course-catalog";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import { createSkillClient } from "@/modules/skills/adapters/http-client";
const RoleCoursePicker = lazy(() => import("./role-course-picker"));
const courses = createCourseClient(),
  skills = createSkillClient();
export function PublicCourses() {
  const { t, locale } = useI18n();
  const { details, open, setOpen } = useDetailsOpen();
  return (
    <div className="learning-workspace">
      <PageHeading
        eyebrow={t("Learning path")}
        title={t("Explore resources for your next role.")}
        description={t(
          "Browse reviewed resources without an account. Start from a job description, choose a topic, then keep an example of what you build.",
        )}
        action={
          <div className="button-row">
            {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
              <Link className="button secondary" href="/learning/" prefetch={false}>
                {t("My learning plan")}
              </Link>
            )}
            <Link className="button secondary" href={skillDirectoryHref(locale)} prefetch={false}>
              {directoryCopy[locale].link}
            </Link>
            <Link className="button secondary" href="/prepare/">
              {t("Application preparation")}
            </Link>
          </div>
        }
      />
      <CourseShortcuts />
      <Link className={quiz.invite} href={courseTrailIndexHref(locale)} prefetch={false}>
        <BookOpen size={22} aria-hidden="true" />
        <span>
          <strong>{t("Start from the lesson instead")}</strong>
          {t("Pick a DeepLearning.AI lesson, study it there, then practice the decision here.")}
        </span>
        <ArrowRight size={20} aria-hidden="true" />
      </Link>
      <Link className={quiz.invite} href={challengeHref(challenges[0], locale)} prefetch={false}>
        <Timer size={22} aria-hidden="true" />
        <span>
          <strong>{t("Can you spot a RAG mistake?")}</strong>
          {t("Choose an answer, get feedback and find a DeepLearning.AI lesson.")}
        </span>
        <ArrowRight size={20} aria-hidden="true" />
      </Link>
      <details
        className={styles.panel}
        ref={details}
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary>{t("Choose a course for a job opening")}</summary>
        {open && (
          <Suspense fallback={<p role="status">{t("Loading public requirements…")}</p>}>
            <RoleCoursePicker catalog={courses} />
          </Suspense>
        )}
      </details>
      <CourseCatalog
        standalone
        client={courses}
        skills={skills}
        progress={null}
        busy={false}
        onProgress={() => {}}
        version={0}
        privateEnabled={process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true"}
      />
    </div>
  );
}
