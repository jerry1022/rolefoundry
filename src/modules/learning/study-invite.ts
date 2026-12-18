import type { Locale } from "@/lib/i18n";
import { guideComparisonHref } from "../jobs/guide-comparison";
import { skillLabel } from "../skills/model";
import { courseGuideHref, type CourseOpening } from "./course-guide";
import { catalogCourseHref } from "./course-referral";
import type { LearningCourse } from "./model";

const en = {
  heading: "Invite a study partner · 20 min",
  intro: "Want to practice for these jobs together for 20 minutes?",
  compare: "5 min · Compare the roles and pick one requirement to practice.",
  explain:
    "10 min · Use the project below. Take turns explaining how you would test it and what you would measure.",
  feedback: "5 min · Give each other one suggestion and choose a skill to revisit in the course.",
  preview: "Study invitation preview",
  privacy: "Only the text shown here will be copied. Send it yourself when you’re ready.",
  copy: "Copy study invitation",
  copied: "Invitation copied.",
  manual: "Select the preview and copy the invitation manually.",
};
export const invitationLabels: Record<Locale, typeof en> = {
  en,
  "zh-TW": {
    heading: "邀朋友一起練習 · 20 分鐘",
    intro: "要不要一起花 20 分鐘，為這幾份職缺練習面試？",
    compare: "5 分鐘 · 比較職缺，挑一項想練習的條件。",
    explain: "10 分鐘 · 參考下方的作品練習，輪流說明會怎麼測試、衡量哪些結果。",
    feedback: "5 分鐘 · 互相給一則建議，再選一項技能回課程複習。",
    preview: "共學邀請預覽",
    privacy: "只會複製下方顯示的內容，請自行傳送給朋友。",
    copy: "複製共學邀請",
    copied: "已複製共學邀請。",
    manual: "請選取預覽內容，手動複製邀請。",
  },
  ja: {
    heading: "仲間を練習に誘う · 20 分",
    intro: "この求人に向けて、一緒に 20 分だけ面接の練習をしませんか？",
    compare: "5 分 · 求人を比べて、練習する要件を一つ選びます。",
    explain: "10 分 · 下の課題を使って、何をどうテストし、どんな結果を測るか交代で説明します。",
    feedback: "5 分 · お互いに一つずつアドバイスして、講座で復習するスキルを選びます。",
    preview: "招待文のプレビュー",
    privacy: "下に表示された文章だけがコピーされます。送信はご自身で行ってください。",
    copy: "招待文をコピー",
    copied: "招待文をコピーしました。",
    manual: "プレビューを選択して手動でコピーしてください。",
  },
};

export type StudyInviteInput = {
  origin: string;
  course: LearningCourse;
  openings: CourseOpening[];
  ids: string[];
  locale: Locale;
};

function referral(origin: string, path: string) {
  const url = new URL(path, origin);
  url.searchParams.set("utm_source", "rolefoundry_share");
  url.searchParams.set("utm_medium", "referral");
  url.searchParams.set("utm_campaign", "course_study_invite");
  return url.href;
}

// Build from the published course and original directory projection. Never
// pass in the current URL, filter state, or the visitor's interview notes.
export function studyInvitation({ origin, course, openings, ids, locale }: StudyInviteInput) {
  const comparison = guideComparisonHref(ids, locale);
  const guide = courseGuideHref(course, locale);
  if (!comparison || !guide) return null;
  const rows: string[] = [];
  for (const id of ids) {
    const job = openings.find((entry) => entry.id === id);
    const skills = job?.required.filter((tag) => course.skills.includes(tag.skill));
    if (!job || !skills?.length) return null;
    const title = (locale === "zh-TW" && job.translatedTitle) || job.title;
    const labels = skills.map(
      (tag) => (locale === "zh-TW" && tag.zh) || tag.en || skillLabel(tag.skill),
    );
    rows.push(["• " + job.company, title, labels.join(", ")].join(" · ").replace(/\s+/g, " "));
  }
  const copy = invitationLabels[locale];
  return [
    copy.intro,
    rows.join("\n"),
    copy.compare + "\n" + referral(origin, comparison),
    copy.explain + "\n" + referral(origin, guide + "#exercise"),
    copy.feedback +
      "\nDeepLearning.AI · " +
      course.title.replace(/\s+/g, " ") +
      "\n" +
      catalogCourseHref(course, "course_study_invite"),
  ].join("\n\n");
}
