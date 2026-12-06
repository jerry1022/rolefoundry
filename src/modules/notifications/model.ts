import { z } from "zod";
export const notificationInput = z
  .object({
    expectedRevision: z.number().int().min(0),
    enabled: z.boolean(),
    locale: z.enum(["en", "zh-TW", "ja"]),
    followups: z.boolean(),
    jobChanges: z.boolean(),
    newJobs: z.boolean(),
    radarSearchIds: z
      .array(z.uuid().transform((id) => id.toLowerCase()))
      .max(8)
      .refine((ids) => new Set(ids).size === ids.length)
      .optional(),
  })
  .strict();
export const notificationState = notificationInput.omit({ expectedRevision: true }).extend({
  revision: z.number().int().min(0),
  radarSearchOptions: z
    .array(z.object({ id: z.uuid(), name: z.string().min(1).max(60) }))
    .max(8)
    .optional(),
  history: z.array(
    z.object({
      id: z.uuid(),
      state: z.enum(["queued", "claimed", "sending", "accepted", "unknown", "canceled", "failed"]),
      createdAt: z.string(),
      settledAt: z.string().nullable(),
    }),
  ),
});
export type NotificationState = z.infer<typeof notificationState>;
/** HTTP owner metadata is separate from the stored preference contract. */
export const notificationView = notificationState.extend({ ownerId: z.uuid() });
export const notificationUpdateInput = notificationInput.extend({ expectedOwnerId: z.uuid() });
export type NotificationView = z.infer<typeof notificationView>;
export const digestSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  locale: z.enum(["en", "zh-TW", "ja"]),
  counts: z.object({
    followups: z.number().int().nonnegative(),
    jobChanges: z.number().int().nonnegative(),
    newJobs: z.number().int().nonnegative(),
    radarMatches: z.number().int().nonnegative().optional(),
  }),
});
export type Digest = z.infer<typeof digestSchema>;
export function digestMessage(d: Digest, origin: string) {
  const url = new URL("/workspace/#reminders", origin).href;
  const settings = new URL("/workspace/#email-reminders", origin).href;
  const radar = new URL("/radar/#saved-radar-searches", origin).href;
  const { followups: f, jobChanges: c, newJobs: n, radarMatches = 0 } = d.counts;
  const matchLines = radarMatches
    ? {
        en: `\nNew matches from saved searches: ${radarMatches}\nReview saved searches: ${radar}`,
        "zh-TW": `\n符合已儲存搜尋的新職缺：${radarMatches}\n查看已儲存的搜尋：${radar}`,
        ja: `\n保存した検索条件に一致する新着求人：${radarMatches}\n保存した検索条件を確認：${radar}`,
      }[d.locale]
    : "";
  const copy = {
    en: {
      subject: "Your RoleFoundry reminders",
      body: `Follow-ups due within 24 hours or overdue: ${f}\nTracked job changes: ${c}\nNew published roles: ${n}${matchLines}\n\nOpen your workspace: ${url}\nManage or disable email reminders: ${settings}`,
    },
    "zh-TW": {
      subject: "RoleFoundry 求職提醒",
      body: `24 小時內到期或已逾期的追蹤事項：${f}\n追蹤職缺異動：${c}\n新發布職缺：${n}${matchLines}\n\n開啟工作區：${url}\n管理或關閉電子郵件提醒：${settings}`,
    },
    ja: {
      subject: "RoleFoundry のリマインダー",
      body: `24 時間以内の期限または期限超過のフォローアップ：${f}\n追跡中の求人の変更：${c}\n新しく公開された求人：${n}${matchLines}\n\nワークスペース：${url}\nメール通知の設定・停止：${settings}`,
    },
  }[d.locale];
  return { subject: copy.subject, text: copy.body };
}
