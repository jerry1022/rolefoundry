import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createElement } from "react";
import { CourseWorkSampleLanding } from "@/components/learning/course-work-sample-landing";
import { loadPublicRole } from "@/modules/jobs/public-role-loader";
import {
  interviewRequirementTarget,
  publicRoleRequirementHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { coursePracticeHref, courseWorkSampleHref } from "@/modules/learning/course-links";
import {
  courseraEnrollmentHref,
  requirementMatchesCourseTopic,
} from "@/modules/learning/role-resources";
import {
  courseWorkSamples,
  courseWorkSamplesForRequirement,
  courseWorkSampleRequirementHref,
  courseWorkSample,
  courseWorkSampleId,
  courseWorkSamplePageHref,
  type CourseWorkSample,
} from "@/modules/learning/course-work-samples";
import { publicLearningContext } from "@/modules/learning/server";

type Search = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ sample: string }>; searchParams: Promise<Search> };

function hasRequirementContext(search: Search) {
  return ["job", "version", "requirement"].some((key) => key in search);
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const sample = courseWorkSampleId((await params).sample);
  if (!sample || process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true")
    return { robots: { index: false, follow: true } };

  const course = courseWorkSamples[sample].search;
  const title = `${course} · Interview Project`;
  const description = `Build an interview-ready project connected to DeepLearning.AI's ${course}. Get a practical brief, a deliverable checklist, and a question to rehearse.`;
  const url = publicSiteOrigin() + courseWorkSamplePageHref(sample);
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: {
      index: process.env.VERCEL_ENV !== "preview" && !hasRequirementContext(await searchParams),
      follow: true,
    },
    openGraph: { type: "website", title, description, url },
  };
}

async function currentCourseResource(sample: CourseWorkSample) {
  const { search: q, skill } = courseWorkSamples[sample];
  try {
    const courses = await publicLearningContext().list({ q, skill }, AbortSignal.timeout(3500));
    const reviewed = courses.data.find((course) => courseWorkSample(course) === sample);
    return (
      reviewed && {
        id: reviewed.id,
        versionId: reviewed.versionId,
        url: reviewed.url,
        enrollmentHref: courseraEnrollmentHref(reviewed),
      }
    );
  } catch {
    // The original project brief remains usable during catalog or database interruptions.
    return undefined;
  }
}

async function currentRequirement(sample: CourseWorkSample, search: Search) {
  if (
    "session" in search ||
    "application" in search ||
    typeof search.job !== "string" ||
    typeof search.version !== "string" ||
    typeof search.requirement !== "string"
  )
    return;

  const requested = interviewRequirementTarget(
    new URLSearchParams({
      job: search.job,
      version: search.version,
      requirement: search.requirement,
    }),
  );
  if (!requested) return;
  const job = await loadPublicRole(requested.id).catch(() => null);
  if (job?.versionId !== requested.versionId || !job.sources.some((source) => !source.isDemo))
    return;
  const requirement = job.requirements[requested.index];
  if (!requirement || !requirementMatchesCourseTopic(requirement, courseWorkSamples[sample].topic))
    return;

  return { job, requirement, index: requested.index };
}

export default async function CourseWorkSamplePage({ params, searchParams }: Props) {
  await connection();
  const sample = courseWorkSampleId((await params).sample);
  if (!sample || process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  const search = await searchParams;
  const [resource, target] = await Promise.all([
    currentCourseResource(sample),
    currentRequirement(sample, search),
  ]);
  const context = target && {
    role: target.job.title,
    company: target.job.company,
    requirement: target.requirement.text,
    reference: { id: target.job.id, versionId: target.job.versionId, index: target.index },
    postingHref: publicRoleRequirementHref(target.job, target.index),
    projectHref: courseWorkSampleRequirementHref(sample, target.job, target.index),
    alternatives: courseWorkSamplesForRequirement(target.requirement)
      .filter((other) => other !== sample)
      .map((other) => ({
        id: other,
        href: courseWorkSampleRequirementHref(other, target.job, target.index),
      })),
    practiceHref:
      resource &&
      requirementPracticeHref(
        target.job,
        target.index,
        courseWorkSampleHref(
          coursePracticeHref("/warmup/", resource, { topic: courseWorkSamples[sample].topic }),
        ).split("?")[1],
      ),
  };
  return createElement(CourseWorkSampleLanding, {
    sample,
    resource,
    context,
    unavailableContext: hasRequirementContext(search) && !context,
  });
}
