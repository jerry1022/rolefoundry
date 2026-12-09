import { externalUrlSchema, type Application } from "./model";
export type MessageLanguage = "en" | "zh-TW" | "ja";
export type MessagePurpose = "status" | "confirm" | "reschedule" | "thanks";
export const interviewTimingLimit = 180;
export type RecruiterMessage = {
  subject: string;
  body: string;
  stage: Application["stage"];
  language: MessageLanguage;
  workSampleUrl?: string;
};
const names = { en: "[Your name]", "zh-TW": "[你的姓名]", ja: "[お名前]" };
export function hasMessageNamePlaceholder(text: string) {
  return Object.values(names).some((name) => text.includes(name));
}
export function recruiterMessage(
  record: Pick<Application, "title" | "company" | "stage">,
  language: MessageLanguage,
  options?: { purpose?: MessagePurpose; interviewTiming?: string; workSampleUrl?: string },
): RecruiterMessage | null {
  const { title, company, stage } = record;
  if (stage !== "Saved" && stage !== "Applied" && stage !== "Interview") return null;
  const target = `${title} · ${company}`;
  const purpose = stage === "Interview" ? (options?.purpose ?? "status") : "status";
  const timing = options?.interviewTiming?.replace(/\s+/gu, " ").trim() ?? "";
  if (
    (purpose === "confirm" || purpose === "reschedule") &&
    (!timing || timing.length > interviewTimingLimit)
  )
    return null;
  const templates = {
    en: {
      Saved: [
        `Question about ${target}`,
        `Hello recruiting team,\n\nI am interested in the ${title} role at ${company}. Could you confirm whether applications are still open and share the appropriate application route?`,
      ],
      Applied: [
        `Application follow-up: ${target}`,
        `Hello recruiting team,\n\nI am following up on my application for the ${title} role at ${company}. Could you share any updates on the process or expected next steps? Please let me know if further information would be useful.`,
      ],
      Interview: [
        `Next steps: ${target}`,
        `Hello recruiting team,\n\nRegarding the interview process for the ${title} role at ${company}, could you share the next steps or expected timing? Please let me know if there is anything I should prepare.`,
      ],
    },
    "zh-TW": {
      Saved: [
        `職缺詢問：${target}`,
        `招募團隊您好：\n\n我對 ${company} 的 ${title} 職缺有興趣，想請問目前是否仍接受申請，以及適合的申請管道。`,
      ],
      Applied: [
        `申請進度詢問：${target}`,
        `招募團隊您好：\n\n想詢問我申請 ${company} 的 ${title} 職缺，目前是否有新的進度或預計的下一步。如需我補充資料，請再告知。`,
      ],
      Interview: [
        `面試流程詢問：${target}`,
        `招募團隊您好：\n\n關於 ${company} 的 ${title} 面試流程，想請問接下來的安排與預計時程，以及是否有需要事先準備的事項。`,
      ],
    },
    ja: {
      Saved: [
        `求人についての問い合わせ：${target}`,
        `採用ご担当者様\n\n${company} の ${title} に関心があります。現在も応募を受け付けているか、また応募方法についてご案内いただけますでしょうか。`,
      ],
      Applied: [
        `応募状況の確認：${target}`,
        `採用ご担当者様\n\n${company} の ${title} への応募について、選考状況や今後の予定をお伺いできますでしょうか。追加の情報が必要でしたらお知らせください。`,
      ],
      Interview: [
        `面接の今後の流れについて：${target}`,
        `採用ご担当者様\n\n${company} の ${title} の面接選考について、今後の流れや予定をお伺いできますでしょうか。事前に準備すべき事項があればお知らせください。`,
      ],
    },
  };
  const thanks = {
    en: [
      `Thank you for the interview: ${target}`,
      `Hello recruiting team,\n\nThank you for speaking with me about the ${title} role at ${company}. I appreciated the opportunity to learn more about the role and remain interested. Please let me know if I can provide any additional information.`,
    ],
    "zh-TW": [
      `面試後致謝：${target}`,
      `招募團隊您好：\n\n謝謝您撥空與我面談 ${company} 的 ${title} 職缺。很高興有機會進一步了解這個職位，我仍對這份工作很有興趣。如需我補充資料，請再告知。`,
    ],
    ja: [
      `面接のお礼：${target}`,
      `採用ご担当者様\n\n${company} の ${title} の面接にお時間をいただき、ありがとうございました。業務について理解を深めることができ、引き続きこの職種に関心を持っております。追加の情報が必要でしたらお知らせください。`,
    ],
  };
  const invitations = {
    en: {
      confirm: [
        `Interview confirmation: ${target}`,
        `Hello recruiting team,\n\nThank you for inviting me to interview for the ${title} role at ${company}. I’m confirming that I can attend at ${timing}. Could you share the interview format and any materials I should prepare?`,
      ],
      reschedule: [
        `Interview rescheduling request: ${target}`,
        `Hello recruiting team,\n\nThank you for inviting me to interview for the ${title} role at ${company}. I have a scheduling conflict at the proposed time. I’m available at the following times: ${timing}. Would any of these work for your team?`,
      ],
    },
    "zh-TW": {
      confirm: [
        `確認面試時間：${target}`,
        `招募團隊您好：\n\n謝謝您邀請我參加 ${company} 的 ${title} 面試。我可以在以下時間出席：${timing}。想請問面試形式，以及是否有需要事先準備的資料。`,
      ],
      reschedule: [
        `希望調整面試時間：${target}`,
        `招募團隊您好：\n\n謝謝您邀請我參加 ${company} 的 ${title} 面試。原先安排的時間與我的行程有衝突。我可以配合的時段是：${timing}。想請問其中是否有適合貴團隊的時間？`,
      ],
    },
    ja: {
      confirm: [
        `面接日時の確認：${target}`,
        `採用ご担当者様\n\n${company} の ${title} の面接にお招きいただき、ありがとうございます。ご案内いただいた日時（${timing}）に参加いたします。面接の形式や、事前に準備すべき資料がありましたらご教示いただけますでしょうか。`,
      ],
      reschedule: [
        `面接日程変更のお願い：${target}`,
        `採用ご担当者様\n\n${company} の ${title} の面接にお招きいただき、ありがとうございます。ご提示いただいた日時は都合がつかず、日程の変更をお願いできますでしょうか。候補日時は以下のとおりです：${timing}。ご都合のよい日時がございましたらお知らせください。`,
      ],
    },
  };
  const [subject, message] =
    purpose === "thanks"
      ? thanks[language]
      : purpose === "status"
        ? templates[language][stage]
        : invitations[language][purpose];
  const closing = { en: "Thank you,", "zh-TW": "謝謝您，", ja: "よろしくお願いいたします。" };
  const sampleLabel = {
    en: "I’ve included a relevant work sample for your review.",
    "zh-TW": "附上一份相關作品，供您參考。",
    ja: "ご参考までに、関連する制作実績をお送りします。",
  };
  const workSampleUrl = externalUrlSchema.safeParse(options?.workSampleUrl).data;
  const body = [
    message,
    ...(workSampleUrl ? [`${sampleLabel[language]}\n${workSampleUrl}`] : []),
    `${closing[language]}\n${names[language]}`,
  ].join("\n\n");
  return {
    subject: subject.replace(/\s+/gu, " ").trim(),
    body,
    stage,
    language,
    ...(workSampleUrl ? { workSampleUrl } : {}),
  };
}
