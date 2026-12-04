import { z } from "zod";

export const accessRequestPolicy = "access-request-v1";
export const accessRequestInput = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    locale: z.enum(["en", "zh-TW", "ja"]),
    policyVersion: z.literal(accessRequestPolicy),
    contactPermission: z.literal(true),
  })
  .strict();
export const accessReviewInput = z
  .object({
    expectedOwnerId: z.uuid(),
    expectedRevision: z.number().int().positive(),
    decision: z.enum(["approve", "reject"]),
  })
  .strict();
export const accessMailRetryInput = accessReviewInput.pick({
  expectedRevision: true,
  expectedOwnerId: true,
});
const timestamp = z.iso.datetime({ offset: true });
export const accessRequestRow = z.object({
  id: z.uuid(),
  email: z.email().nullable(),
  locale: z.enum(["en", "zh-TW", "ja"]),
  revision: z.number().int().positive(),
  status: z.enum(["pending", "approved", "rejected"]),
  createdAt: timestamp,
  expiresAt: timestamp,
  reviewedAt: timestamp.nullable(),
  invitationExpiresAt: timestamp.nullable(),
  mailState: z.enum([
    "none",
    "queued",
    "leased",
    "sending",
    "retry",
    "sent",
    "unknown",
    "failed",
    "canceled",
  ]),
  mailAttempts: z.number().int().min(0).max(3),
  mailSettledAt: timestamp.nullable(),
});
export const accessRequestPage = z.object({
  ownerId: z.uuid(),
  data: z.array(accessRequestRow).max(20),
  nextCursor: z.string().nullable(),
});
export type AccessRequestPage = z.infer<typeof accessRequestPage>;
export type AccessRequestRow = z.infer<typeof accessRequestRow>;
export interface AccessRequestClient {
  submit(input: z.infer<typeof accessRequestInput>, signal?: AbortSignal): Promise<void>;
  list(cursor?: string, signal?: AbortSignal): Promise<AccessRequestPage>;
  review(id: string, input: z.infer<typeof accessReviewInput>, signal?: AbortSignal): Promise<void>;
  retryMail(
    id: string,
    input: z.infer<typeof accessMailRetryInput>,
    signal?: AbortSignal,
  ): Promise<void>;
}
export const accessInvitationMail = z.object({
  id: z.uuid(),
  email: z.email(),
  locale: z.enum(["en", "zh-TW", "ja"]),
  expiresAt: timestamp,
});
export function accessInvitationMessage(
  mail: z.infer<typeof accessInvitationMail>,
  origin: string,
) {
  const url = new URL(origin);
  if (
    url.origin !== origin ||
    url.username ||
    url.password ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
    )
  )
    throw Error("Invalid invitation origin");
  const account = new URL("/account/", url).href;
  const expiry = new Date(mail.expiresAt).toISOString();
  const copy = {
    en: {
      subject: "Your RoleFoundry access request was approved",
      text: `An administrator approved your access request. Sign in with the email address that received this message: ${account}\n\nInvitation expires: ${expiry} (UTC). You still need to verify your email with a sign-in code. No account or AI analysis is created by this message.\n\nIf you did not request access, you can ignore this email.`,
    },
    "zh-TW": {
      subject: "RoleFoundry 使用申請已核准",
      text: `管理員已核准你的使用申請。請使用收到此信的 email 登入：${account}\n\n邀請到期時間：${expiry}（UTC）。登入仍須透過驗證碼確認 email；此信不會建立帳號或執行 AI 分析。\n\n若你未提出申請，可忽略此信。`,
    },
    ja: {
      subject: "RoleFoundry の利用申請が承認されました",
      text: `管理者が利用申請を承認しました。このメールを受信したアドレスでログインしてください：${account}\n\n招待の有効期限：${expiry}（UTC）。ログインコードによるメール認証が必要です。このメールによってアカウントやAI分析は作成されません。\n\n申請した覚えがない場合は、このメールを無視してください。`,
    },
  }[mail.locale];
  return copy;
}
