"use client";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { PageHeading } from "../ui/page-heading";
import { CourseCatalog } from "./course-catalog";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import { createSkillClient } from "@/modules/skills/adapters/http-client";
const courses = createCourseClient(),
  skills = createSkillClient();
export function PublicCourses() {
  const { t } = useI18n();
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
            <Link className="button secondary" href="/prepare/">
              {t("Application preparation")}
            </Link>
          </div>
        }
      />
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
