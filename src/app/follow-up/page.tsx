import type { Metadata } from "next";
import { PublicFollowUp } from "@/components/applications/public-follow-up";
import { publicSiteOrigin } from "@/modules/jobs/public-site";

const title = "Job application and interview follow-up email templates";
const description =
  "Draft an application status email, an interview thank-you or a rescheduling request in English, Traditional Chinese or Japanese. Free, no sign-in.";
const url = publicSiteOrigin() + "/follow-up/";
export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: { title, description, url },
};
export default PublicFollowUp;
