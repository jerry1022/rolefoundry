import type { Application } from "./model";
export type MessageLanguage = "en" | "zh-TW" | "ja";
export type RecruiterMessage = {
  subject: string;
  body: string;
  stage: Application["stage"];
  language: MessageLanguage;
};
const names = { en: "[Your name]", "zh-TW": "[你的姓名]", ja: "[お名前]" };
export function hasMessageNamePlaceholder(text: string) {
  return Object.values(names).some((name) => text.includes(name));
}
/** Only target title/company labels enter the template; notes and other application fields are excluded. */
export function recruiterMessage(
  record: Pick<Application, "title" | "company" | "stage">,
  language: MessageLanguage,
): RecruiterMessage | null {
  const { title, company, stage } = record;
  if (stage !== "Saved" && stage !== "Applied" && stage !== "Interview") return null;
  const target = `${title} · ${company}`;
  const copy = {
    en: {
      Saved: [
        `Question about ${target}`,
        `Hello recruiting team,\n\nI am interested in the ${title} role at ${company}. Could you confirm whether applications are still open and share the appropriate application route?\n\nThank you,\n${names.en}`,
      ],
      Applied: [
        `Application follow-up: ${target}`,
        `Hello recruiting team,\n\nI am following up on my application for the ${title} role at ${company}. Could you share any updates on the process or expected next steps? Please let me know if further information would be useful.\n\nThank you,\n${names.en}`,
      ],
      Interview: [
        `Next steps: ${target}`,
        `Hello recruiting team,\n\nRegarding the interview process for the ${title} role at ${company}, could you share the next steps or expected timing? Please let me know if there is anything I should prepare.\n\nThank you,\n${names.en}`,
      ],
    },
    "zh-TW": {
      Saved: [
        `職缺詢問：${target}`,
        `招募團隊您好：\n\n我對 ${company} 的 ${title} 職缺有興趣，想請問目前是否仍接受申請，以及適合的申請管道。\n\n謝謝您，\n${names["zh-TW"]}`,
      ],
      Applied: [
        `申請進度詢問：${target}`,
        `招募團隊您好：\n\n想詢問我申請 ${company} 的 ${title} 職缺，目前是否有新的進度或預計的下一步。如需我補充資料，請再告知。\n\n謝謝您，\n${names["zh-TW"]}`,
      ],
      Interview: [
        `面試流程詢問：${target}`,
        `招募團隊您好：\n\n關於 ${company} 的 ${title} 面試流程，想請問接下來的安排與預計時程，以及是否有需要事先準備的事項。\n\n謝謝您，\n${names["zh-TW"]}`,
      ],
    },
    ja: {
      Saved: [
        `求人についての問い合わせ：${target}`,
        `採用ご担当者様\n\n${company} の ${title} に関心があります。現在も応募を受け付けているか、また応募方法についてご案内いただけますでしょうか。\n\nよろしくお願いいたします。\n${names.ja}`,
      ],
      Applied: [
        `応募状況の確認：${target}`,
        `採用ご担当者様\n\n${company} の ${title} への応募について、選考状況や今後の予定をお伺いできますでしょうか。追加の情報が必要でしたらお知らせください。\n\nよろしくお願いいたします。\n${names.ja}`,
      ],
      Interview: [
        `面接の今後の流れについて：${target}`,
        `採用ご担当者様\n\n${company} の ${title} の面接選考について、今後の流れや予定をお伺いできますでしょうか。事前に準備すべき事項があればお知らせください。\n\nよろしくお願いいたします。\n${names.ja}`,
      ],
    },
  }[language][stage];
  return { subject: copy[0].replace(/\s+/gu, " ").trim(), body: copy[1], stage, language };
}
