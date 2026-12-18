import { expect, it, vi } from "vitest";
import type { PublishedJob } from "../../src/modules/jobs/model";
import type { LearningCourse } from "../../src/modules/learning/model";
import type { CourseCatalog } from "../../src/modules/learning/ports";
import { companyCourseChoices } from "../../src/modules/learning/company-courses";
import { matchingCourseLesson } from "../../src/modules/learning/course-lessons";
import {
  courseMatchesRequirement,
  loadRequirementCourses,
  requirementCourseMatches,
  requirementCourseTeachingSkill,
  roleCourses,
  roleSkillTopics,
} from "../../src/modules/learning/role-resources";

it("selects three distinct mandatory topics and pins their original requirement positions", () => {
  const requirements = [
    { priority: "preferred", skills: ["python"] },
    { priority: "mandatory", skills: ["rag", "evaluation"] },
    { priority: "mandatory", skills: ["rag", "agents", "monitoring"] },
  ] as PublishedJob["requirements"];
  expect(roleSkillTopics(requirements)).toEqual([
    { skill: "rag", requirementIndex: 1 },
    { skill: "evaluation", requirementIndex: 1 },
    { skill: "agents", requirementIndex: 2 },
  ]);
});

it("fetches the next skill page when the first has only ineligible courses", async () => {
  const course = (overrides: Partial<LearningCourse> = {}) =>
    ({
      id: crypto.randomUUID(),
      providerId: "deeplearning-ai",
      availability: "available",
      url: "https://www.deeplearning.ai/courses/authored-local-fixture/",
      skills: ["rag"],
      source: { isDemo: false },
      ...overrides,
    }) as LearningCourse;
  const result = course();
  const list = vi
    .fn<CourseCatalog["list"]>()
    .mockResolvedValueOnce({
      data: [
        course({ availability: "uncertain" }),
        course({ skills: ["python"] }),
        course({ url: "https://example.test/other-course" }),
      ],
      nextCursor: "second",
      revision: 1,
      dictionaryVersion: 1,
    })
    .mockResolvedValueOnce({ data: [result], nextCursor: null, revision: 1, dictionaryVersion: 1 });
  const signal = new AbortController().signal;
  expect(await roleCourses({ list }, "rag", signal)).toEqual([result]);
  expect(list).toHaveBeenNthCalledWith(2, { skill: "rag", cursor: "second" }, signal);

  list
    .mockResolvedValueOnce({
      data: [result],
      nextCursor: "try-later",
      revision: 1,
      dictionaryVersion: 1,
    })
    .mockRejectedValueOnce(new Error("Temporary lookup failure"));
  expect(await roleCourses({ list }, "rag", signal)).toEqual([result]);
});

it("prioritizes mandatory requirements and verifies the exact reviewed course", async () => {
  const requirements = [
    { priority: "preferred", text: "Familiarity with vLLM" },
    { priority: "mandatory", text: "PyTorchLightning and Python" },
    { priority: "mandatory", text: "Operate multimodal data pipelines" },
    { priority: "mandatory", text: "Build models in ＰｙＴｏｒｃｈ" },
    { priority: "mandatory", text: "Maintain ETL for reporting" },
  ] as PublishedJob["requirements"];
  const matches = requirementCourseMatches(requirements);
  expect(matches.map(({ topic, requirementIndex }) => [topic.key, requirementIndex])).toEqual([
    ["multimodal-pipelines", 2],
    ["pytorch", 3],
    ["data-engineering", 4],
  ]);
  const resource = {
    providerId: "deeplearning-ai",
    availability: "available",
    url: "https://www.deeplearning.ai/specializations/pytorch-for-deep-learning-professional-certificate/",
    source: { isDemo: false },
  } as LearningCourse;
  const demo = { ...resource, source: { ...resource.source, isDemo: true } };
  const otherCourse = { ...resource, url: "https://www.deeplearning.ai/courses/unrelated" };
  const list = vi.fn<CourseCatalog["list"]>().mockResolvedValue({
    data: [demo, otherCourse, resource],
    nextCursor: null,
    revision: 1,
    dictionaryVersion: 1,
  });
  const signal = new AbortController().signal;
  expect(await loadRequirementCourses({ list }, matches, signal)).toEqual([
    { key: "multimodal-pipelines", requirementIndex: 2, course: undefined },
    { key: "pytorch", requirementIndex: 3, course: resource },
    { key: "data-engineering", requirementIndex: 4, course: undefined },
  ]);
  expect(courseMatchesRequirement(resource, requirements[3], "pytorch")).toBe(true);
  expect(courseMatchesRequirement(resource, requirements[2], "pytorch")).toBe(false);
  expect(courseMatchesRequirement(demo, requirements[3], "pytorch")).toBe(false);
});

it("matches structured LLM outputs to the exact Pydantic lesson", () => {
  const requirements = [
    { priority: "mandatory", text: "Build structured outputs for monthly finance reports." },
    { priority: "preferred", text: "Use structured outputs and tool calling in LLM workflows." },
  ] as PublishedJob["requirements"];
  const matches = requirementCourseMatches(requirements);
  expect(matches.map(({ topic, requirementIndex }) => [topic.key, requirementIndex])).toEqual([
    ["structured-llm-outputs", 1],
  ]);
  const combined = requirementCourseMatches([
    {
      priority: "mandatory",
      text: "Build with LLMs: prompts, structured outputs, tool calling, agent loops, and evals.",
    },
  ]);
  expect(combined.map(({ topic }) => topic.key)).toEqual([
    "structured-llm-outputs",
    "agent-evaluation",
  ]);
  const skill = requirementCourseTeachingSkill("structured-llm-outputs");
  expect(skill).toBe("agents");
  const url = "https://www.deeplearning.ai/courses/pydantic-for-llm-workflows/";
  expect(matchingCourseLesson(url, skill!)).toBe("validate-llm-output");
  expect(matchingCourseLesson(url, "evaluation")).toBeUndefined();
});

it("matches specific applied systems topics and retains employer priority", () => {
  const requirements = [
    { priority: "preferred", text: "Experience with speech recognition or TTS" },
    { priority: "mandatory", text: "Propose an agent memory strategy" },
    { priority: "mandatory", text: "Build hybrid search with reranking" },
    { priority: "mandatory", text: "Be the voice of the customer" },
  ] as PublishedJob["requirements"];
  expect(
    requirementCourseMatches(requirements).map(({ topic, requirementIndex }) => [
      topic.key,
      requirementIndex,
    ]),
  ).toEqual([
    ["agent-memory", 1],
    ["advanced-retrieval", 2],
    ["voice-agents", 0],
  ]);
  const voiceCourse = {
    providerId: "deeplearning-ai",
    availability: "available",
    url: "https://www.deeplearning.ai/courses/building-live-voice-agents-with-googles-adk",
    source: { isDemo: false },
  } as LearningCourse;
  expect(courseMatchesRequirement(voiceCourse, requirements[0], "voice-agents")).toBe(true);
  expect(courseMatchesRequirement(voiceCourse, requirements[3], "voice-agents")).toBe(false);
});

it.each([
  ["Evaluate tool-using agents", "Monitor deployed ML models for drift"],
  ["建立 AI 代理的評估流程", "追蹤模型漂移"],
  ["AI エージェントの評価を設計する", "データドリフトを検出する"],
])(
  "links agent evaluation and model monitoring to reviewed course topics in %s / %s",
  (agent, ml) => {
    const requirements = [
      { priority: "mandatory", text: "Evaluate agents' performance for the sales team" },
      { priority: "mandatory", text: "Maintain cloud infrastructure monitoring" },
      { priority: "preferred", text: ml },
      { priority: "mandatory", text: agent },
    ] as PublishedJob["requirements"];
    // Without an AI qualifier, the same verb can refer to evaluating people.
    expect(
      requirementCourseMatches(requirements).map(({ topic, requirementIndex }) => [
        topic.key,
        requirementIndex,
      ]),
    ).toEqual([
      ["agent-evaluation", 3],
      ["production-ml-monitoring", 2],
    ]);

    const resource = {
      providerId: "deeplearning-ai",
      availability: "available",
      url: "https://www.deeplearning.ai/courses/evaluating-ai-agents",
      source: { isDemo: false },
    } as LearningCourse;
    expect(courseMatchesRequirement(resource, requirements[3], "agent-evaluation")).toBe(true);
    expect(courseMatchesRequirement(resource, requirements[2], "production-ml-monitoring")).toBe(
      false,
    );
    expect(
      matchingCourseLesson(resource.url, requirementCourseTeachingSkill("agent-evaluation")!),
    ).toBe("agent-evaluation");
  },
);

it("matches adjacent agent and evaluation skills in a requirement without matching unrelated evaluation", () => {
  for (const text of [
    "Practical GenAI experience with retrieval, agents, evaluation and orchestration.",
    "Hands-on experience with agent loops, and evals.",
  ]) {
    expect(
      requirementCourseMatches([{ text, priority: "mandatory" }]).map(({ topic }) => topic.key),
    ).toContain("agent-evaluation");
  }
  const unrelated = "Deploy LLM agents and independently evaluate ASR quality.";
  expect(
    requirementCourseMatches([{ text: unrelated, priority: "mandatory" }]).map(
      ({ topic }) => topic.key,
    ),
  ).not.toContain("agent-evaluation");
});

it("requires both Python and a relevant file or scripting task before suggesting the CSV project", () => {
  for (const text of [
    "Process CSV exports with Ｐｙｔｈｏｎ.",
    "①Ｐｙｔｈｏｎでファイルを検証",
    "Use Python3 for scripting.",
    "熟悉 Python 資料處理",
    "Pythonでファイルを検証する",
    "Linux and infrastructure automation with Bash/Python.",
  ]) {
    expect(requirementCourseMatches([{ priority: "mandatory", text }])[0].topic.key).toBe("python-files");
  }
  for (const text of ["CPython file internals", "Use Python for ML", "Support CSV uploads with Java"]) {
    expect(requirementCourseMatches([{ priority: "mandatory", text }])).toHaveLength(0);
  }
  const combined = requirementCourseMatches([
    { priority: "mandatory", text: "Train with PyTorch and use Python for CSV processing." },
  ]);
  expect(combined.map(({ topic }) => topic.key)).toEqual(["pytorch", "python-files"]);
});

it("links SQL analysis tasks to the reporting exercise without matching database names", () => {
  const topics = (text: string) =>
    requirementCourseMatches([{ text, priority: "mandatory" }]).map(({ topic }) => topic.key);
  for (const text of [
    "Use SQL and data analysis independently to check decisions.",
    "Write SQL queries for stakeholders.",
    "用ＳＱＬ進行資料分析",
    "SQLでデータ分析を行う",
    "SQL joins and aggregation",
  ]) expect(topics(text)).toContain("sql-analytics");
  expect(topics("Experimental design, Python, advanced SQL and distributed data processing."))
    .toEqual(["sql-analytics", "python-files"]);
  for (const text of [
    "PostgreSQL queries", "NoSQL analytics", "MySQL查詢", "SQL and Java",
    "Advanced SQL administration", "SQL Server operations",
  ]) expect(topics(text)).not.toContain("sql-analytics");
});

it("suggests pilot decisions for AI product delivery without assuming generic product expertise", () => {
  const matches = (text: string) => requirementCourseMatches([{ priority: "mandatory", text }])
    .find(({ topic }) => topic.key === "ai-product-pilot")?.topic.path;
  for (const text of [
    "Ship an AI feature to real customers",
    "Hands-on delivery of an agent-based AI prototype or feature",
    "7+ years in product management, including shipping at least one AI product from concept to real users.",
    "Evaluate AI pilots",
    "推動 AI 產品上線",
    "AIプロダクトの導入を担当",
  ]) expect(matches(text)).toBe("/courses/ai-for-everyone");
  for (const text of [
    "Experience working with AI product managers.",
    "Product manager with 5 years of experience.",
    "AI product marketing", "AI tools for presentations", "AI產品經理", "AI製品の営業",
  ]) expect(matches(text)).toBeUndefined();
});

it.each([
  [
    "rag-query-routing",
    "rag",
    "RAG query routing",
    "RAG 查詢分流",
    "RAGのクエリルーティング",
    "Configure IP routing on network switches.",
  ],
  [
    "data-agent-observations",
    "evaluation",
    "Trace SQL agents",
    "資料代理的效能",
    "データエージェントの評価",
    "Review the data analyst's performance.",
  ],
  [
    "support-handoff",
    "automation",
    "Multi-agent handoffs",
    "多代理交接",
    "マルチエージェントの引き継ぎ",
    "Handoff between support shifts",
  ],
  [
    "feature-validation",
    "product",
    "Spec-driven development",
    "規格驅動開發",
    "仕様駆動開発",
    "Draft a product specification.",
  ],
  [
    "answer-guardrail",
    "evaluation",
    "LLM output guardrails",
    "LLM 輸出護欄",
    "LLMの出力ガードレール",
    "Inspect guardrails on roads.",
  ],
  [
    "agent-memory",
    "agents",
    "Semantic tool memory",
    "AI 代理長期記憶",
    "エージェントのメモリ",
    "Compare server memory usage.",
  ],
  [
    "vllm",
    "evaluation",
    "vLLM inference",
    "量測 vLLM",
    "ｖＬＬＭ で測定",
    "Compare general LLM workflows",
  ],
])(
  "matches only specific %s terms in three languages to its reviewed lesson",
  (key, skill, en, zh, ja, negative) => {
    for (const text of [en, zh, ja]) {
      const [match] = requirementCourseMatches([{ text, priority: "mandatory" }]);
      expect(match?.topic.key).toBe(key);
      expect(requirementCourseTeachingSkill(key)).toBe(skill);
      const url = "https://www.deeplearning.ai" + match.topic.path;
      const lesson =
        key === "agent-memory" ? "agent-tool-memory" : key === "vllm" ? "inference-benchmark" : key;
      expect(matchingCourseLesson(url, skill)).toBe(lesson);
      const course = {
        providerId: "deeplearning-ai",
        source: { isDemo: false },
        availability: "available",
        url,
      } as LearningCourse;
      const row: PublishedJob["requirements"][number] = {
        text,
        priority: "mandatory",
        skills: [],
        sourceSkills: [],
        skillLabels: {},
      };
      expect(courseMatchesRequirement(course, row, key)).toBe(true);
      expect(courseMatchesRequirement({ ...course, url: url + "-other" }, row, key)).toBe(false);
      expect(courseMatchesRequirement({ ...course, availability: "retired" }, row, key)).toBe(
        false,
      );
    }
    expect(requirementCourseMatches([{ text: negative, priority: "mandatory" }])).toEqual([]);
  },
);

it("keeps a second agent evaluation only when independently mentioned", () => {
  const matches = (text: string) =>
    requirementCourseMatches([{ text, priority: "mandatory" }]).map(({ topic }) => topic.key);
  expect(matches("Data agent evals and SQL agent evals")).toEqual(["data-agent-observations"]);
  expect(matches("データエージェントの評価")).toEqual(["data-agent-observations"]);
  expect(matches("Data agent evals and AI agent evaluation")).toEqual([
    "data-agent-observations",
    "agent-evaluation",
  ]);
});

it.each([
  [
    "production-ml-deployment",
    "Deploying machine learning models",
    "機器學習模型部署",
    "機械学習モデルの本番運用",
    "/courses/machine-learning-in-production",
  ],
  [
    "applied-ml",
    "Design ML experiments and evaluate ML models",
    "規劃機器學習實驗",
    "機械学習モデル評価",
    "/specializations/machine-learning",
  ],
  [
    "recommendation-systems",
    "Build recommendation systems",
    "建立推薦系統",
    "協調フィルタリング",
    "/specializations/machine-learning",
  ],
  [
    "llm-development",
    "Practical LLM development",
    "微調大型語言模型",
    "LLMのファインチューニング",
    "/courses/generative-ai-with-llms",
  ],
  [
    "ai-assisted-coding",
    "Daily fluency with AI development tools like Claude Code",
    "使用 AI 輔助程式設計",
    "AI コーディング支援",
    "/specializations/generative-ai-for-software-development",
  ],
  [
    "agent-workflows",
    "LLM APIs, MCP, agent frameworks",
    "規劃 AI 代理工作流",
    "AI エージェントのワークフロー",
    "/courses/agentic-ai",
  ],
  [
    "generative-ai-tools",
    "Use generative AI tools effectively",
    "使用生成式 AI 工具",
    "生成AIツールの活用",
    "/courses/generative-ai-for-everyone",
  ],
])(
  "matches %s in three languages and validates the exact published course for %s",
  (key, en, zh, ja, path) => {
    const resource = {
      providerId: "deeplearning-ai",
      availability: "available",
      url: "https://www.deeplearning.ai" + path,
      source: { isDemo: false },
    } as LearningCourse;
    for (const text of [en, zh, ja]) {
      const requirement = { text, priority: "mandatory" } as PublishedJob["requirements"][number];
      expect(requirementCourseMatches([requirement]).map(({ topic }) => topic.key)).toEqual([key]);
      expect(courseMatchesRequirement(resource, requirement, key)).toBe(true);
      expect(
        courseMatchesRequirement({ ...resource, url: resource.url + "-other" }, requirement, key),
      ).toBe(false);
      expect(
        courseMatchesRequirement(
          { ...resource, availability: "retired" },
          requirement,
          key,
        ),
      ).toBe(false);
    }
  },
);

it("leaves generic, unrelated and explicitly waived experience out of named course suggestions", () => {
  for (const text of [
    "Prepare recommendations for customers",
    "Production systems deployment",
    "Computer science degree including ML",
    "Develop agent relationships and APIs",
    "No prior experience with recommendation systems required",
    "ML model deployment experience is not required",
    "不需要具備推薦系統經驗",
    "LLM開発の経験は不問",
    "No PyTorch experience required",
    "Assess recruiting agents",
    "No SQL joins required",
  ]) {
    expect(requirementCourseMatches([{ text, priority: "mandatory" }]), text).toHaveLength(0);
  }
  expect(
    requirementCourseMatches([
      { text: "No PyTorch experience required, but deploy ML models.", priority: "mandatory" },
    ]).map(({ topic }) => topic.key),
  ).toEqual(["production-ml-deployment"]);
  expect(
    requirementCourseMatches([
      { text: "Monitor deployed ML models for drift.", priority: "mandatory" },
      { text: "Work with production ML systems", priority: "preferred" },
    ]).map(({ topic }) => topic.key),
  ).toEqual(["production-ml-monitoring"]);
});

it("ranks courses by mandatory skill overlap, then a matching lesson, then catalog order", () => {
  const course = (path: string, skills: string[]) =>
    ({ url: "https://www.deeplearning.ai/" + path, skills }) as LearningCourse;
  const a = course("courses/a", ["python"]);
  const b = course("courses/b", ["python", "agents"]);
  const intro = course("courses/ai-python-for-beginners", ["python", "automation"]);
  const joint = course("specializations/data-analytics", ["sql", "python"]);
  const irrelevant = course("courses/other", ["sql", "agents"]);
  const options = [a, b, intro, joint, irrelevant];
  const ranked = companyCourseChoices(options, "python", [{ skill: "python" }, { skill: "sql" }]);
  expect(ranked.map((r) => r.course)).toEqual([joint, intro, a, b]);
  expect(ranked[0].overlap).toEqual(["python", "sql"]);
  expect(ranked[1].lesson).toBe("python-file-handling");
  expect(ranked[2].overlap).toEqual(["python"]);
  expect(companyCourseChoices(options, "python", [{ skill: "python" }])[0].course).toBe(intro);
  expect(options[0]).toBe(a);
});
