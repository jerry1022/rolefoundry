import { describe, expect, it } from "vitest";
import {
  crawl,
  crawlAdapters,
  crawlLimits,
  type CrawlContext,
} from "../../src/modules/ingestion/crawl";
import { classify, inferLevel, experienceYears } from "../../src/modules/ingestion/crawl/classify";
import { htmlBlocks } from "../../src/modules/ingestion/crawl/html";
import { describe as sections, headingKind } from "../../src/modules/ingestion/crawl/sections";
import { skillMatcher } from "../../src/modules/ingestion/crawl/skills";
import { StaticFeedRegistry } from "../../src/modules/ingestion/adapters/safe-feed";
import { FeedImportHandler } from "../../src/modules/ingestion/feed-handler";
import { sanitizeImport } from "../../src/modules/ingestion/input";
import { planImport } from "../../src/modules/ingestion/normalizer";
import { Sha256ImportDigest, Sha256ImportKey } from "../../src/modules/ingestion/adapters/identity";
import type {
  ImportSource,
  SanitizedImport,
  SkillDictionary,
} from "../../src/modules/ingestion/model";
import type { FeedExecutionStore } from "../../src/modules/ingestion/ports";
import { TaskFailure } from "../../src/modules/tasks/model";
import { publicationFields } from "../../src/modules/jobs/model";
import { locationMatches } from "../../src/modules/jobs/location";

const dictionary: SkillDictionary = {
  version: 1,
  createdAt: "2026-11-29T00:00:00Z",
  skills: [
    {
      id: "python",
      nameEn: "Python",
      nameZhTw: "Python",
      description: "",
      status: "active",
      redirectTo: null,
    },
    {
      id: "rag",
      nameEn: "Retrieval-augmented generation",
      nameZhTw: "檢索增強生成",
      description: "",
      status: "active",
      redirectTo: null,
    },
    {
      id: "evaluation",
      nameEn: "Evaluation",
      nameZhTw: "評估",
      description: "",
      status: "active",
      redirectTo: null,
    },
    {
      id: "old-evals",
      nameEn: "Evals",
      nameZhTw: "評測",
      description: "",
      status: "merged",
      redirectTo: "evaluation",
    },
    { id: "go", nameEn: "Go", nameZhTw: "Go", description: "", status: "active", redirectTo: null },
  ],
  aliases: [
    { skillId: "rag", locale: "en", alias: "RAG", normalizedAlias: "rag" },
    // "agents" names two concepts, so it is ambiguous and never emitted.
    { skillId: "python", locale: "en", alias: "agents", normalizedAlias: "agents" },
    { skillId: "rag", locale: "en", alias: "agents", normalizedAlias: "agents" },
  ],
  relations: [],
  trackSkills: [],
};

const description = `
<h2><strong>About Example Labs</strong></h2><p>Example Labs builds dependable assistants.</p>
<h3>About the role</h3><p>You will build retrieval systems that answer questions with cited sources.</p>
<h3>Responsibilities</h3><ul><li><p>Ship RAG pipelines to production</p></li><li><p>Design offline evals for answer quality</p></li></ul>
<h3>You may be a good fit if you have</h3><ul><li><p>5+ years of Python experience</p></li><li><p>Experience with large language models</p></li></ul>
<h3>Preferred qualifications</h3><ul><li>Experience with Go services</li></ul>
<h3>Benefits</h3><ul><li>Generous leave</li></ul>`;

const greenhouseListing = {
  jobs: [
    {
      id: 1001,
      absolute_url: "https://job-boards.greenhouse.io/example/jobs/1001",
      title: "Senior Applied AI Engineer",
      company_name: "Example Labs",
      location: { name: "Taipei" },
      metadata: [{ name: "Location Type", value: "Hybrid" }],
      content: description
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .concat(
          '&lt;div class="pay-range"&gt;&lt;span&gt;$190,000&lt;/span&gt;&lt;span class="divider"&gt;&amp;mdash;&lt;/span&gt;&lt;span&gt;$230,000 USD&lt;/span&gt;&lt;/div&gt;',
        ),
    },
    {
      id: 1002,
      absolute_url: "https://job-boards.greenhouse.io/example/jobs/1002",
      title: "Revenue Accounting Manager",
      company_name: "Example Labs",
      location: { name: "Taipei" },
      metadata: null,
      content: "&lt;p&gt;Close the books.&lt;/p&gt;",
    },
  ],
  meta: { total: 2 },
};

const leverListing = [
  {
    id: "lever-1",
    text: "Machine Learning Engineer",
    hostedUrl: "https://jobs.lever.co/example/lever-1",
    categories: { location: "Remote, Taiwan", allLocations: ["Remote, Taiwan", "Tokyo", " "] },
    workplaceType: "remote",
    descriptionPlain: "Join the ranking team.\nWe train recommendation models.",
    lists: [
      { text: "What you'll do", content: "<li>Train ranking models</li>" },
      { text: "Requirements", content: "<li>Python and evaluation experience</li>" },
    ],
    salaryRange: { min: 1200000, max: 1800000, currency: "TWD", interval: "per-year-salary" },
  },
];

const ashbyListing = {
  jobs: [
    {
      id: "ashby-1",
      title: "Research Engineer, Post-Training",
      jobUrl: "https://jobs.ashbyhq.com/example/ashby-1",
      location: "San Francisco",
      secondaryLocations: [{ location: " Singapore " }, { location: "san francisco" }],
      workplaceType: "OnSite",
      isListed: true,
      descriptionHtml: description,
      compensation: {
        summaryComponents: [
          {
            compensationType: "Salary",
            interval: "1 YEAR",
            currencyCode: "USD",
            minValue: 250000,
            maxValue: 300000,
          },
          {
            compensationType: "EquityCashValue",
            interval: "1 YEAR",
            currencyCode: "USD",
            minValue: null,
            maxValue: null,
          },
        ],
      },
    },
    {
      id: "ashby-hidden",
      title: "Research Engineer",
      jobUrl: "https://jobs.ashbyhq.com/example/ashby-hidden",
      isListed: false,
      descriptionHtml: description,
    },
  ],
};

const source: ImportSource = {
  id: crypto.randomUUID(),
  kind: "jobs",
  status: "active",
  fingerprint: "crawler-policy-v1",
  allowedHosts: ["job-boards.greenhouse.io", "jobs.lever.co", "jobs.ashbyhq.com"],
  permittedFields: [...publicationFields],
  allowClosure: true,
  provider: null,
};

function context(overrides: Partial<CrawlContext> = {}): CrawlContext {
  return {
    company: "Example Labs",
    allowedHosts: source.allowedHosts,
    permittedFields: source.permittedFields,
    allowClosure: true,
    closeMissing: true,
    known: [],
    sealed: [],
    dictionary,
    ...overrides,
  };
}

describe("provider adapters", () => {
  it("parses Greenhouse escaped content, workplace metadata and pay ranges", () => {
    const listing = crawlAdapters.greenhouse.parse(JSON.stringify(greenhouseListing));
    expect(listing.complete).toBe(true);
    expect(listing.postings).toHaveLength(2);
    const [first] = listing.postings;
    expect(first).toMatchObject({
      externalId: "1001",
      company: "Example Labs",
      workplace: "Hybrid",
      salary: { min: 190000, max: 230000, currency: "USD", interval: "year" },
    });
    expect(first.descriptionHtml).toContain("<h3>Responsibilities</h3>");
  });

  it("treats a Greenhouse listing shorter than its reported total as partial", () => {
    const listing = crawlAdapters.greenhouse.parse(
      JSON.stringify({ ...greenhouseListing, meta: { total: 9 } }),
    );
    expect(listing.complete).toBe(false);
  });

  it("parses Lever lists, listed locations and structured salary ranges", () => {
    const [posting] = crawlAdapters.lever.parse(JSON.stringify(leverListing)).postings;
    expect(posting).toMatchObject({
      company: null,
      location: "Remote, Taiwan; Tokyo",
      workplace: "Remote",
      salary: { min: 1200000, max: 1800000, currency: "TWD", interval: "year" },
    });
    expect(posting.descriptionHtml).toContain("<h3>Requirements</h3>");
  });

  it("excludes unlisted Ashby postings and keeps listed locations and salary", () => {
    const listing = crawlAdapters.ashby.parse(JSON.stringify(ashbyListing));
    expect(listing.postings.map((posting) => posting.externalId)).toEqual(["ashby-1"]);
    expect(listing.postings[0]).toMatchObject({
      location: "San Francisco; Singapore",
      workplace: "On-site",
      salary: { min: 250000, max: 300000, currency: "USD", interval: "year" },
    });
  });

  it("skips malformed or oversized optional locations without dropping a posting", () => {
    const [primary] = ashbyListing.jobs;
    const listing = crawlAdapters.ashby.parse(
      JSON.stringify({
        jobs: [
          {
            ...primary,
            secondaryLocations: [
              null,
              { location: 42 },
              { location: "bad\u0000" },
              { location: "a".repeat(210) },
              { location: "東京" },
            ],
          },
          {
            ...primary,
            id: "secondary-only",
            location: null,
            secondaryLocations: [{ location: "Taipei" }],
          },
        ],
      }),
    );
    expect(listing.complete).toBe(true);
    expect(listing.postings.map((posting) => posting.location)).toEqual([
      "San Francisco; 東京",
      "Taipei",
    ]);
    expect(
      crawlAdapters.lever.parse(
        JSON.stringify([
          { ...leverListing[0], categories: { location: "Taipei", allLocations: {} } },
        ]),
      ).postings[0].location,
    ).toBe("Taipei");
  });

  it("rejects malformed provider replies and marks skipped postings as partial", () => {
    expect(() => crawlAdapters.ashby.parse("{")).toThrow();
    expect(() => crawlAdapters.lever.parse(JSON.stringify({ jobs: [] }))).toThrow();
    const listing = crawlAdapters.lever.parse(JSON.stringify([...leverListing, { id: "x" }]));
    expect(listing.postings).toHaveLength(1);
    expect(listing.complete).toBe(false);
  });
});

describe("description parsing", () => {
  it("keeps explicit at-least-one alternatives together across ATS paragraph bullets", () => {
    const result = sections(
      htmlBlocks(
        "<h3>Minimum qualifications</h3><li>Experience with at least one of:</li>" +
          "<div>　・self-supervised learning<br>　・4D scene reconstruction<br>　・video generation<br>　・large-scale pretraining</div>" +
          "<li>Good English proficiency</li><h3>Nice to haves</h3><li>Japanese proficiency</li>",
      ),
    );
    expect(result.requirements).toEqual([
      "Experience with at least one of: self-supervised learning; 4D scene reconstruction; video generation; large-scale pretraining",
      "Good English proficiency",
    ]);
    expect(result.preferred).toEqual(["Japanese proficiency"]);
  });
  it("does not turn all-of or unqualified bullets into an alternative group", () => {
    const result = sections(
      htmlBlocks(
        "<h3>Requirements</h3><li>Experience with all of:</li><div>・Python<br>・Go</div>" +
          "<li>Experience with one of:</li><h3>Preferred qualifications</h3><div>・RAG</div>",
      ),
    );
    expect(result.requirements).toEqual([
      "Experience with all of",
      "・Python",
      "・Go",
      "Experience with one of",
    ]);
    expect(result.preferred).toEqual(["・RAG"]);
  });
  it("preserves role sections in standalone bold headings with line breaks", () => {
    const result = sections(
      htmlBlocks(
        "<strong>Job Summary<br /><br /></strong>Build retrieval systems.<br /><br />" +
          "<strong>Key Responsibilities<br /><br /></strong><ul><li>Evaluate model outputs</li></ul>" +
          "<strong>Required Skills And Qualifications</strong><br /><br /><ul><li>Python experience</li></ul>" +
          "<b>Preferred Qualifications<br /></b><ul><li>RAG experience</li></ul>",
      ),
    );
    expect(result).toEqual({
      summary: "Build retrieval systems.",
      responsibilities: ["Evaluate model outputs"],
      requirements: ["Python experience"],
      preferred: ["RAG experience"],
    });
  });
  it("keeps inline emphasis in prose rather than treating it as a new section", () => {
    const blocks = htmlBlocks(
      "<p>Work with <strong>Python</strong><br />and retrieval.</p>" +
        "<p>Experience with <b>models<br /></b>is useful.</p>",
    );
    expect(blocks.every((block) => block.kind === "text")).toBe(true);
    expect(sections(blocks).summary).toBe(
      "Work with Python and retrieval. Experience with models is useful.",
    );
  });
  it("reads headings, list items wrapped in paragraphs and bold-paragraph headings", () => {
    const blocks = htmlBlocks(
      "<p><strong>What you'll do:</strong></p><ul><li><p>Build &amp; ship</p></li></ul><p>• Plain bullet</p><script>x()</script>",
    );
    expect(blocks).toEqual([
      { kind: "heading", text: "What you'll do" },
      { kind: "item", text: "Build & ship" },
      { kind: "item", text: "Plain bullet" },
    ]);
  });

  it("orders heading rules so preferred and thrive phrases are not misfiled", () => {
    expect(headingKind("Preferred qualifications")).toBe("preferred");
    expect(headingKind("You might thrive in this role if you")).toBe("requirements");
    expect(headingKind("In this role, you will")).toBe("responsibilities");
    expect(headingKind("About OpenAI")).toBe("other");
    expect(headingKind("About the team")).toBe("summary");
    expect(headingKind("Benefits")).toBe("other");
  });

  it("uses a role introduction before the first duty when no separate overview exists", () => {
    const introduction =
      "In this role you will use numerical simulation and machine learning to turn industrial research questions into tools that engineering teams can test.";
    const result = sections(
      htmlBlocks(`
        <h2>About Example Labs</h2><p>A lab building AI tools for research teams.</p>
        <h2>Meet us at our conference</h2><p>Come talk to our recruiters.</p>
        <h2>What you will do</h2><p>${introduction}</p>
        <p>Discovery and research</p><ul><li>Scope a testable customer project.</li></ul>
        <h2>Qualifications</h2><ul><li>Experience with numerical simulation.</li></ul>
      `),
    );
    expect(result.summary).toBe(introduction);
    expect(result.responsibilities).toContain("Scope a testable customer project.");
    expect(result.responsibilities).not.toContain(introduction);
    expect(result.requirements).toEqual(["Experience with numerical simulation."]);
  });

  it("does not promote company background or duties after the introduction area", () => {
    const paragraph =
      "This long paragraph describes a portfolio of unrelated initiatives and has enough characters to be mistaken for an introduction.";
    const result = sections(
      htmlBlocks(`
        <h2>About Example Labs</h2><p>${paragraph}</p>
        <h2>What you will do</h2><ul><li>Test the system on real use cases.</li></ul>
        <p>${paragraph}</p>
      `),
    );
    expect(result.summary).toBeNull();
  });

  it.each([
    "The Impact You’ll Make at Example Labs",
    "The impact you'll make",
    "Impact you will make",
  ])("keeps the full role introduction and any duty bullets under %s", (heading) => {
    const result = sections(
      htmlBlocks(`
          <h3>About Example Labs</h3><p>General employer background.</p>
          <h3>${heading}</h3>
          <p>Join a team that builds simulation tools for field researchers.</p>
          <p>Your focus will be measuring prediction errors against field observations.</p>
          <ul><li>Document the accuracy of the baseline.</li></ul>
          <h3>What You’ll Work On</h3><ul><li>Evaluate changes using held-out observations.</li></ul>
          <h3>What We’re Looking For</h3><ul><li>Experience with Python.</li></ul>
          <h3>Preferred qualifications</h3><ul><li>Experience with time series.</li></ul>
        `),
    );
    expect(result).toEqual({
      summary:
        "Join a team that builds simulation tools for field researchers. Your focus will be measuring prediction errors against field observations.",
      responsibilities: [
        "Document the accuracy of the baseline.",
        "Evaluate changes using held-out observations.",
      ],
      requirements: ["Experience with Python."],
      preferred: ["Experience with time series."],
    });
  });

  it("splits a description into summary, responsibilities and requirements", () => {
    const result = sections(htmlBlocks(description));
    expect(result.summary).toBe(
      "You will build retrieval systems that answer questions with cited sources.",
    );
    expect(result.responsibilities).toEqual([
      "Ship RAG pipelines to production",
      "Design offline evals for answer quality",
    ]);
    expect(result.requirements).toEqual([
      "5+ years of Python experience",
      "Experience with large language models",
    ]);
    expect(result.preferred).toEqual(["Experience with Go services"]);
  });

  it("keeps an inline bonus optional and excludes a standalone recruiting tag", () => {
    const result = sections(
      htmlBlocks(`
        <h3>What we’re looking for</h3>
        <ul>
          <li>Python experience</li>
          <li>Bonus: experience with real-time inference</li>
          <li>Experience running A/B tests</li>
        </ul>
        <p>#LI-TEST1</p>
      `),
    );
    expect(result.requirements).toEqual(["Python experience", "Experience running A/B tests"]);
    expect(result.preferred).toEqual(["Bonus: experience with real-time inference"]);
  });
});

describe("classification", () => {
  it("assigns AI career paths from titles and skips non-AI roles", () => {
    expect(classify("Research Engineer, Post-Training", "")?.specialization).toBe("ai-research");
    expect(classify("Software Engineer, Inference", "")?.specialization).toBe("mlops-platform");
    expect(classify("Senior Applied AI Engineer", "")).toEqual({
      specialization: "ai-llm-applications",
      track: "Engineering & data",
    });
    expect(classify("Product Manager, Agents", "")?.track).toBe("Product & strategy");
    expect(classify("Revenue Accounting Manager", "")).toBeNull();
  });

  it("skips business functions around AI teams but keeps technical roles in them", () => {
    for (const title of [
      "Recruiter, Applied AI",
      "Senior Counsel, AI Product",
      "Supply Chain Program Manager - AI Infrastructure",
      "Head of ASEAN, Applied AI",
      "Model Policy Manager, Agentic Safety",
      "People Research Scientist, Recruiting",
    ])
      expect(classify(title, "")).toBeNull();
    expect(classify("Senior Machine Learning Engineer - Policy & Safety", "")?.specialization).toBe(
      "machine-learning",
    );
    expect(classify("Applied AI Architect, Startups", "")?.specialization).toBe(
      "ai-product-consulting",
    );
    // Ambiguous words need AI context from the role sections.
    expect(classify("Customer Support Agent", "Answer tickets.")).toBeNull();
    expect(classify("Perception Lead", "Brand perception surveys.")).toBeNull();
  });

  it("requires an AI-dense description for generic titles", () => {
    const dense = "We fine-tune large language models, build retrieval and run inference.";
    expect(classify("Data Analyst", "Weekly sales dashboards.")).toBeNull();
    expect(classify("Data Analyst", dense)?.specialization).toBe("data-analytics-science");
    expect(classify("Software Engineer", "Build payment flows.")).toBeNull();
    expect(classify("Software Engineer", dense)?.specialization).toBe("ai-llm-applications");
  });

  it("imports AI deployment and field CTO roles when their work is technical", () => {
    const landing = "https://jobs.ashbyhq.com/example";
    const jobs = [
      {
        id: "deployment",
        title: "AI Deployment Strategist, Industrial Engineering",
        role: "Design a solution architecture for customer pilots and plan deployment reviews.",
      },
      {
        id: "field-cto",
        title: "Field CTO, APAC",
        role: "Advise customers on their AI roadmap, model evaluation and deployment architecture.",
      },
      {
        id: "general-cto",
        title: "Field CTO, Americas",
        role: "Support an enterprise cloud migration and maintain deployment architecture.",
      },
      {
        id: "sales",
        title: "AI Deployment Strategist, Sales",
        role: "Sell AI evaluation plans and advise buyers on model selection.",
      },
      {
        id: "company-boilerplate",
        title: "Field CTO",
        role: "Measure partner signups and negotiate annual contracts.",
      },
    ].map(({ id, title, role }) => ({
      id,
      title,
      jobUrl: `${landing}/${id}`,
      location: "Singapore",
      descriptionHtml:
        "<h2>About Example Labs</h2><p>We build enterprise AI and deployment architecture.</p>" +
        `<h2>Responsibilities</h2><p>${role}</p>`,
    }));
    const result = crawl("ashby", JSON.stringify({ jobs }), {
      company: "Example Labs",
      allowedHosts: ["jobs.ashbyhq.com"],
      permittedFields: publicationFields,
      dictionary,
      allowClosure: false,
      closeMissing: false,
      known: [],
      sealed: [],
    });
    expect(result.records.map((record) => record.externalId)).toEqual(["deployment", "field-cto"]);
    for (const record of result.records) {
      expect(record.fields).toMatchObject({
        specialization: "ai-product-consulting",
        track: "Product & strategy",
        location: "Singapore",
      });
    }
    expect(classify("AI Deployment Strategist", "Measure partner signups.")).toBeNull();
  });

  it("imports technical program leadership when the responsibilities show model delivery", () => {
    const jobs = [
      {
        id: "active-learning",
        title: "Senior Technical Program Manager, Active Learning Loop",
        responsibility: "Lead delivery of the active learning loop for our perception team.",
      },
      {
        id: "platform",
        title: "Technical Programme Manager, Infrastructure",
        responsibility:
          "Coordinate rollout and reliability improvements for machine learning platforms.",
      },
      {
        id: "boilerplate",
        title: "Technical Program Manager, Infrastructure",
        responsibility: "Coordinate office IT migrations and vendor renewals.",
      },
      {
        id: "familiarity",
        title: "Technical Program Manager, Cloud",
        responsibility: "Maintain stakeholder dashboards and prepare milestone updates.",
      },
      {
        id: "adjacent",
        title: "Technical Program Manager, Supply Chain",
        responsibility: "Lead purchase planning for machine learning infrastructure.",
      },
    ].map(({ id, title, responsibility }) => ({
      id,
      text: title,
      hostedUrl: `https://jobs.lever.co/example/${id}`,
      categories: { location: "Tokyo" },
      description: "<h2>About Example Labs</h2><p>We build AI platforms.</p>",
      lists: [
        { text: "Responsibilities", content: `<li>${responsibility}</li>` },
        {
          text: "Qualifications",
          content: "<li>Familiarity with machine learning infrastructure.</li>",
        },
      ],
    }));
    const result = crawl("lever", JSON.stringify(jobs), {
      company: "Example Labs",
      allowedHosts: ["jobs.lever.co"],
      permittedFields: publicationFields,
      dictionary,
      allowClosure: false,
      closeMissing: false,
      known: [],
      sealed: [],
    });
    expect(result.records.map((record) => record.externalId)).toEqual([
      "active-learning",
      "platform",
    ]);
    for (const record of result.records) {
      expect(record.fields).toMatchObject({
        specialization: "ai-product-consulting",
        track: "Product & strategy",
        location: "Tokyo",
      });
    }
  });

  it("sets level and experience only from explicit signals", () => {
    expect(inferLevel("Senior ML Engineer")).toBe("Senior");
    expect(inferLevel("ML Engineer")).toBeNull();
    expect(inferLevel("Machine Learning Intern")).toBe("Intern");
    expect(experienceYears(["3+ years with Python", "5 years in ML"])).toBe(3);
    expect(experienceYears(["Strong Python"])).toBeNull();
  });
});

describe("dictionary skills", () => {
  it("returns unambiguous active canonical IDs and skips short or ambiguous terms", () => {
    const match = skillMatcher(dictionary);
    expect(match("Python, RAG and evals with agents in Go", 9).sort()).toEqual([
      "evaluation",
      "python",
      "rag",
    ]);
    expect(match("Python python RAG", 1)).toHaveLength(1);
  });
});

describe("crawl envelope", () => {
  it("does not assert every alternative skill as mandatory while retaining separate required skills", () => {
    const listing = [
      {
        id: "choice",
        text: "ML Engineer",
        hostedUrl: "https://jobs.lever.co/example/choice",
        lists: [
          {
            text: "Minimum qualifications",
            content:
              "<li>Experience with at least one of:</li><div>・Python<br>・Go</div><li>RAG experience</li>",
          },
        ],
      },
    ];
    const { records } = crawl("lever", JSON.stringify(listing), context());
    expect(records[0].fields.requirements).toEqual([
      { text: "Experience with at least one of: Python; Go", priority: "mandatory", skills: [] },
      { text: "RAG experience", priority: "mandatory", skills: ["rag"] },
    ]);
  });
  it("emits AI postings with only known, permitted fields", () => {
    const { records, summary } = crawl("greenhouse", JSON.stringify(greenhouseListing), context());
    expect(summary).toMatchObject({ listed: 2, aiRelated: 1, closures: 0, emitted: 1 });
    expect(records[0].fields).toMatchObject({
      title: "Senior Applied AI Engineer",
      company: "Example Labs",
      specialization: "ai-llm-applications",
      level: "Senior",
      workplace: "Hybrid",
      conditions: { experienceYears: 5 },
      requirements: [
        { text: "5+ years of Python experience", priority: "mandatory", skills: ["python"] },
        { text: "Experience with large language models", priority: "mandatory", skills: [] },
        { text: "Experience with Go services", priority: "preferred", skills: [] },
      ],
    });
    const narrow = crawl(
      "greenhouse",
      JSON.stringify(greenhouseListing),
      context({
        permittedFields: ["title", "company", "track", "specialization", "summary", "requirements"],
      }),
    );
    expect(Object.keys(narrow.records[0].fields).sort()).toEqual([
      "company",
      "requirements",
      "specialization",
      "summary",
      "title",
      "track",
    ]);
  });

  it("skips postings outside the source's allowed hosts", () => {
    const { records } = crawl(
      "greenhouse",
      JSON.stringify(greenhouseListing),
      context({ allowedHosts: ["careers.example.invalid"] }),
    );
    expect(records).toEqual([]);
  });

  it("closes missing known postings only from a complete, non-empty listing", () => {
    const known = [
      {
        externalId: "1001",
        url: "https://job-boards.greenhouse.io/example/jobs/1001",
        lastSeenAt: null,
      },
      {
        externalId: "gone",
        url: "https://job-boards.greenhouse.io/example/jobs/gone",
        lastSeenAt: null,
      },
    ];
    const listing = JSON.stringify(greenhouseListing);
    expect(crawl("greenhouse", listing, context({ known })).records[0]).toEqual({
      externalId: "gone",
      url: known[1].url,
      state: "closed",
      fields: {},
    });
    for (const blocked of [
      context({ known, closeMissing: false }),
      context({ known, allowClosure: false }),
    ])
      expect(crawl("greenhouse", listing, blocked).summary.closures).toBe(0);
    const partial = JSON.stringify({ ...greenhouseListing, meta: { total: 5 } });
    expect(crawl("greenhouse", partial, context({ known })).summary.closures).toBe(0);
    const empty = JSON.stringify({ jobs: [], meta: { total: 0 } });
    expect(crawl("greenhouse", empty, context({ known })).summary.closures).toBe(0);
  });

  it("withholds a mass closure that looks like a provider fault", () => {
    const known = Array.from({ length: 30 }, (_, index) => ({
      externalId: `old-${index}`,
      url: `https://job-boards.greenhouse.io/example/jobs/old-${index}`,
      lastSeenAt: null,
    }));
    const { summary } = crawl("greenhouse", JSON.stringify(greenhouseListing), context({ known }));
    expect(summary).toMatchObject({ closures: 0, closuresWithheld: 30 });
  });

  it("puts never-sealed postings first, then the least recently sealed, within the row limit", () => {
    const jobs = Array.from({ length: crawlLimits.records + 20 }, (_, index) => ({
      ...greenhouseListing.jobs[0],
      id: 5000 + index,
      absolute_url: `https://job-boards.greenhouse.io/example/jobs/${5000 + index}`,
    }));
    const text = JSON.stringify({ jobs, meta: { total: jobs.length } });
    // Run 1 has nothing sealed yet, so it takes the first 100 in listing order.
    const first = crawl("greenhouse", text, context());
    expect(first.records).toHaveLength(crawlLimits.records);
    expect(first.summary.deferred).toBe(20);
    // Run 2 (rows may still await review, so nothing is linked): the other 20 come first,
    // followed by the 80 least recently sealed rows from run 1.
    const sealed = first.records.map((record) => record.externalId);
    const second = crawl("greenhouse", text, context({ sealed }));
    expect(second.records.slice(0, 20).map((record) => record.externalId)).toEqual(
      jobs.slice(crawlLimits.records).map((job) => String(job.id)),
    );
    expect(second.records.slice(20).map((record) => record.externalId)).toEqual(
      sealed.slice(0, 80),
    );
  });

  it("produces rows the reviewed import planner accepts without blocking issues", () => {
    const { records } = crawl("ashby", JSON.stringify(ashbyListing), context());
    const content = sanitizeImport(JSON.stringify({ records }), "json", source);
    expect(content.rejected).toEqual([]);
    const plan = planImport(
      content,
      { source, dictionary, existing: [], matches: [] },
      new Sha256ImportKey(),
    );
    expect(plan.rows[0].issues.filter((issue) => issue.blocking)).toEqual([]);
    expect(plan.rows[0].candidate).toMatchObject({
      company: "Example Labs",
      level: null,
      location: "San Francisco; Singapore",
    });
    expect(locationMatches(String(plan.rows[0].candidate?.location), "新加坡")).toBe(true);
    expect(locationMatches(String(plan.rows[0].candidate?.location), "東京")).toBe(false);
  });
});

describe("crawler feed definitions and handler", () => {
  const definition = {
    id: "example-greenhouse",
    kind: "jobs",
    format: "json",
    url: "https://boards-api.greenhouse.io/v1/boards/example/jobs?content=true",
    allowedHosts: ["boards-api.greenhouse.io"],
  };

  it("keeps existing definition revisions and validates adapter definitions", () => {
    const plain = new StaticFeedRegistry([definition]).find("example-greenhouse", "jobs")!;
    const crawler = new StaticFeedRegistry([{ ...definition, adapter: "greenhouse" }]).find(
      "example-greenhouse",
      "jobs",
    )!;
    expect(plain.adapter).toBeUndefined();
    expect(crawler.adapter).toBe("greenhouse");
    expect(crawler.revision).not.toBe(plain.revision);
    expect(new StaticFeedRegistry([definition]).find("example-greenhouse", "jobs")!.revision).toBe(
      plain.revision,
    );
    expect(() => new StaticFeedRegistry([{ ...definition, adapter: "monster" }])).toThrow();
    expect(
      () => new StaticFeedRegistry([{ ...definition, format: "csv", adapter: "greenhouse" }]),
    ).toThrow();
    expect(
      () => new StaticFeedRegistry([{ ...definition, kind: "courses", adapter: "lever" }]),
    ).toThrow();
  });

  function harness(crawlInput: Awaited<ReturnType<FeedExecutionStore["load"]>>["crawl"]) {
    const registry = new StaticFeedRegistry([
      { ...definition, adapter: "greenhouse", company: "Example Labs" },
    ]);
    const feed = registry.find("example-greenhouse", "jobs")!;
    const sealed: SanitizedImport[] = [];
    const store: FeedExecutionStore = {
      load: async () => ({
        source,
        feedId: feed.id,
        feedRevision: feed.revision,
        waitSeconds: 0,
        crawl: crawlInput,
      }),
      prepare: async (_lease, content) => {
        sealed.push(content);
        return crypto.randomUUID();
      },
      failure: async () => {},
    };
    const handler = new FeedImportHandler(
      store,
      registry,
      { read: async () => JSON.stringify(greenhouseListing) },
      new Sha256ImportDigest(),
    );
    const lease = {
      taskId: crypto.randomUUID(),
      messageId: "1",
      kind: "catalog.fetch",
      token: crypto.randomUUID(),
      leaseSeconds: 30,
    } as Parameters<FeedImportHandler["execute"]>[0];
    return { handler, lease, sealed };
  }

  it("seals only AI-related postings as an ordinary import batch", async () => {
    const { handler, lease, sealed } = harness({
      closeMissing: false,
      known: [],
      sealed: [],
      dictionary,
    });
    await handler.execute(lease, new AbortController().signal);
    expect(sealed[0].rows.map((row) => row.externalId)).toEqual(["1001"]);
    expect(sealed[0].rejected).toEqual([]);
  });

  it("fails closed when the database does not supply crawl context", async () => {
    const { handler, lease } = harness(undefined);
    await expect(handler.execute(lease, new AbortController().signal)).rejects.toBeInstanceOf(
      TaskFailure,
    );
  });
});
