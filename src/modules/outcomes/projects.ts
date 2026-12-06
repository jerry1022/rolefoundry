import { z } from "zod";
import { portfolioUrlSchema } from "../profile/model";
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((v) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v));
export const projectMilestones = ["baseline", "evaluation", "readme"] as const;
export const projectCreateSchema = z
  .object({
    packetId: z.uuid(),
    requirement: text(1000).min(1),
    locale: z.enum(["en", "zh-TW", "ja"]),
  })
  .strict();
export const projectEditSchema = z
  .object({
    expectedRevision: z.number().int().positive(),
    completed: z
      .array(z.enum(projectMilestones))
      .max(3)
      .refine((v) => new Set(v).size === v.length),
    evidenceUrl: portfolioUrlSchema.nullable(),
    note: text(2000),
  })
  .strict();
export type ProjectEdit = z.infer<typeof projectEditSchema>;
export const portfolioProjectSchema = z
  .object({
    id: z.uuid(),
    ownerId: z.uuid(),
    packetId: z.uuid(),
    title: z.string(),
    requirement: z.string().min(1).max(1000),
    locale: z.enum(["en", "zh-TW", "ja"]),
    weeklyHours: z.number().int().min(1).max(80),
    revision: z.number().int().positive(),
    completed: z.array(z.enum(projectMilestones)),
    evidenceUrl: portfolioUrlSchema.nullable(),
    note: z.string().max(2000),
    createdAt: z.string(),
  })
  .strict();
export type PortfolioProject = z.infer<typeof portfolioProjectSchema>;
export const projectPageSchema = z
  .object({ ownerId: z.uuid(), data: z.array(portfolioProjectSchema).max(50) })
  .strict();
export type ProjectPage = z.infer<typeof projectPageSchema>;

export function projectPracticeReturnFragment(projectId: string) {
  return new URLSearchParams({ portfolioProject: projectId }).toString();
}

export function projectPracticeReturnHref(hash: string) {
  if (!hash.startsWith("#")) return;
  const params = new URLSearchParams(hash.slice(1));
  if (params.size !== 1) return;
  const project = z.uuid().safeParse(params.get("portfolioProject"));
  if (project.success) return `/projects/?${new URLSearchParams({ record: project.data })}`;
}

/** A small, explicitly proposed scope. Completion never changes a skill claim. */
export function portfolioBrief(
  project: Pick<PortfolioProject, "requirement" | "weeklyHours" | "locale">,
) {
  if (!Number.isInteger(project.weeklyHours) || project.weeklyHours < 1 || project.weeklyHours > 80)
    throw Error("A positive weekly budget is required");
  const minutes = Math.min(720, project.weeklyHours * 120);
  const setup = Math.floor(minutes * 0.3),
    evaluation = Math.floor(minutes * 0.4),
    readme = minutes - setup - evaluation;
  const requirement = project.requirement.normalize("NFKC").toLowerCase();
  const recipe = /\b(rag|llm|agent|retrieval|generative)\b|語言模型|生成式/.test(requirement)
    ? 0
    : /\b(machine learning|model|pytorch|tensorflow|research)\b|機器學習|研究/.test(requirement)
      ? 1
      : /\b(python|sql|data|pipeline)\b|資料/.test(requirement)
        ? 2
        : /\b(product|strategy|stakeholder|communication|business)\b|產品|溝通|策略/.test(
              requirement,
            )
          ? 3
          : 4;
  const scopes = {
    en: [
      "Create a tiny document-search demo from three openly licensed documents. Start with keyword retrieval, write up to 20 questions and record whether each returned passage supports an answer. A paid model is optional.",
      "Compare one simple baseline with one small model on a licensed dataset. Fix the split and random seed, keep evaluation examples separate, and record one metric plus error cases.",
      "Build a small data-validation pipeline using at most 20 synthetic records. Specify the schema, reject malformed records, and show before/after counts plus five edge-case tests.",
      "Write a concise decision memo for one hypothetical product workflow. Compare two alternatives against explicit criteria and five scenarios. Label assumptions; do not invent user interviews or business results.",
      "Choose one small workflow relevant to the quoted requirement. Use synthetic or openly licensed data, at most 20 examples, and one baseline.",
    ],
    "zh-TW": [
      "使用三份開放授權文件建立小型文件搜尋展示。先做關鍵字檢索，撰寫最多 20 個問題，記錄回傳段落是否足以支持回答；付費模型為選用。",
      "使用授權資料集比較一個簡單基準與一個小型模型，固定切分及亂數種子，保留獨立評估範例，記錄一個指標與錯誤案例。",
      "使用最多 20 筆合成資料建立小型資料驗證流程，定義結構、拒絕格式錯誤的資料，展示處理前後筆數與五項邊界測試。",
      "針對一個假想產品流程撰寫簡短決策文件，以明確條件與五個情境比較兩種方案，標示假設，不虛構使用者訪談或商業成果。",
      "選擇與原文需求相關的一個小型流程，使用合成或開放授權資料、最多 20 筆範例與一個基準版本。",
    ],
    ja: [
      "公開ライセンスの文書3件で小さな文書検索デモを作ります。キーワード検索から始め、最大20問を用意し、検索箇所が回答の根拠になるか記録します。有料モデルは任意です。",
      "利用許諾のあるデータで単純な基準手法と小さなモデルを比較します。分割と乱数シードを固定し、評価例を分離して指標を一つと誤りの事例を記録します。",
      "最大20件の合成データで小さな検証処理を作ります。スキーマを定義し、不正な入力を拒否して前後の件数と境界条件5例のテストを示します。",
      "仮想の製品フローについて短い意思決定メモを書きます。明確な基準と5つの状況で2案を比較し、仮定を明示します。利用者インタビューや事業成果を捏造しません。",
      "引用した要件に関連する小さな処理を一つ選びます。合成データまたは公開ライセンスのデータを最大20件使い、基準実装を一つ用意します。",
    ],
  }[project.locale];
  const copy = {
    en: {
      title: "One reproducible demonstration",
      scope:
        scopes[recipe] +
        " Reduce scope if it exceeds the two-week budget. A project cannot replace required years of experience, credentials or work authorization.",
      steps: [
        "Save a runnable baseline and document the input/output contract.",
        "Evaluate the baseline on five held-out examples. Record failures, limitations, and one measured improvement.",
        "Write setup instructions, data licensing, your contribution, measured results and limitations. Add a reproducible test command.",
      ],
      headers: [
        "Goal and requirement",
        "Scope and non-goals",
        "Setup and data license",
        "Baseline and evaluation",
        "Results (fill in actual observations)",
        "My contribution",
        "Limitations and next step",
      ],
      placeholder: "[Fill in after doing the work; no results are claimed yet.]",
    },
    "zh-TW": {
      title: "一份可重現的小型展示",
      scope:
        scopes[recipe] +
        " 若超出兩週預算，請縮小範圍。作品無法取代職缺要求的年資、資格或工作許可。",
      steps: [
        "儲存可執行的基準版本，記錄輸入與輸出規格。",
        "用五筆保留範例評估基準版本，記錄失敗、限制與一項實測改善。",
        "撰寫安裝方式、資料授權、自己的貢獻、實測結果與限制，提供可重現的測試指令。",
      ],
      headers: [
        "目標與職缺需求",
        "範圍與不包含項目",
        "安裝方式與資料授權",
        "基準版本與評估",
        "結果（填入實際觀察）",
        "自己的貢獻",
        "限制與下一步",
      ],
      placeholder: "[完成工作後填入，目前尚未聲稱任何結果。]",
    },
    ja: {
      title: "再現可能な小規模デモ",
      scope:
        scopes[recipe] +
        " 2週間の予算を超える場合は範囲を縮小してください。作品は必要な経験年数、資格、就労資格の代わりにはなりません。",
      steps: [
        "実行できる基準実装を保存し、入出力の仕様を記録する。",
        "未使用の5例で基準実装を評価し、失敗例、限界、実測した改善を一つ記録する。",
        "セットアップ、データのライセンス、自分の貢献、実測結果、限界、再現できるテストコマンドを記載する。",
      ],
      headers: [
        "目的と求人要件",
        "対象範囲と対象外",
        "セットアップとデータライセンス",
        "基準実装と評価",
        "結果（実際の観察を記入）",
        "自分の貢献",
        "限界と次の一歩",
      ],
      placeholder: "[実施後に記入してください。現時点では成果を主張していません。]",
    },
  }[project.locale];
  return {
    title: copy.title,
    scope: copy.scope,
    totalMinutes: minutes,
    steps: projectMilestones.map((id, i) => ({
      id,
      text: copy.steps[i],
      minutes: [setup, evaluation, readme][i],
    })),
    readme: `# ${copy.title}\n\n> ${project.requirement.replace(/\n/g, "\n> ")}\n\n${copy.scope}\n\n${copy.headers.map((h) => `## ${h}\n\n${copy.placeholder}`).join("\n\n")}\n`,
  };
}
