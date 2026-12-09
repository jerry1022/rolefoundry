import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createElement } from "react";
import { CourseWorkSampleLanding } from "@/components/learning/course-work-sample-landing";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { courseraEnrollmentHref } from "@/modules/learning/role-resources";
import {
  courseWorkSamples,
  courseWorkSample,
  courseWorkSampleId,
  courseWorkSamplePageHref,
  type CourseWorkSample,
} from "@/modules/learning/course-work-samples";
import { publicLearningContext } from "@/modules/learning/server";

type Props = { params: Promise<{ sample: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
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
    robots: { index: process.env.VERCEL_ENV !== "preview", follow: true },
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

export default async function CourseWorkSamplePage({ params }: Props) {
  await connection();
  const sample = courseWorkSampleId((await params).sample);
  if (!sample || process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return createElement(CourseWorkSampleLanding, {
    sample,
    resource: await currentCourseResource(sample),
  });
}
