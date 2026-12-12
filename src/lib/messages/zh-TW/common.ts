import type { Messages } from "./types";

/** Generic UI words shared by several product areas; keep area-specific wording in its own file. */
export const common = {
  "Switching to {language}…": "正在切換至{language}…",
  "Could not load {language}. Select it again to retry.": "無法載入{language}。請再選一次以重試。",
  "e.g. Singapore, 新加坡, シンガポール": "例如：Singapore、新加坡、シンガポール",
  Skill: "技能",
  "Choose a published role": "選擇已發布的職缺",
  "Review reason": "審核原因",
  "Not supplied": "未提供",
  Conditions: "條件",
  Education: "學歷",
  Experience: "經驗",
  Mandatory: "必要",
  None: "無",
  "Plan learning for this role": "為這個職缺規劃學習",
  Preferred: "加分",
  "Prepare a tracking record": "建立追蹤紀錄",
  "Review resume for this role": "針對這個職缺檢視履歷",
  Track: "方向",
  "Visit original source ↗": "前往原始來源 ↗",
  "Weekly learning hours": "每週學習時數",
  "Work authorization": "工作許可",
  "Checking administrator access…": "正在確認管理員權限…",
} satisfies Messages;
