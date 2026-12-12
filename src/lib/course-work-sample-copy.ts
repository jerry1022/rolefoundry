import type { CourseWorkSample } from "@/modules/learning/course-work-samples";
import { msg } from "./i18n";

type WorkSampleCopy = {
  title: string;
  prompt: string;
  criteria: string;
  question: string;
  module?: string;
  source?: { label: string; url: string };
  starter?: { path: string; label: string; instructions: string };
};

export const workSampleCopy: Record<CourseWorkSample, WorkSampleCopy> = {
  "advanced-rag-pipeline": {
    title: msg("Build a RAG evaluation report"),
    prompt: msg(
      "Use public documents to compare keyword retrieval and one alternative on the same ten questions. Include two questions the documents cannot answer.",
    ),
    criteria: msg(
      "Save a short report with the test questions, supporting citations, results for both methods, one failure case and a reproducible setup.",
    ),
    question: msg(
      "When did your retrieval change help or hurt, and how did you check that the answer was supported by its citations?",
    ),
  },
  "agent-evaluation": {
    title: msg("Build an agent evaluation report"),
    prompt: msg(
      "Test a small agent on ten fixed tasks with a stubbed tool. Include a timeout and an invalid tool response. Compare two versions on the same tasks.",
    ),
    criteria: msg(
      "Save a short report with task success, latency, tool failures, one before-and-after trace and a reproducible setup.",
    ),
    question: msg(
      "Which failure did you fix first, and what evidence showed that your change helped without introducing a regression?",
    ),
  },
  "validate-llm-output": {
    title: msg("Build an LLM output validation work sample"),
    starter: {
      path: "/resources/rolefoundry-structured-output-starter.py",
      label: msg("Download Python validation starter"),
      instructions: msg(
        "Install Pydantic 2 in a Python environment, then run the starter. Add one synthetic failure and explain where you would stop the workflow.",
      ),
    },
    prompt: msg(
      "Run the same synthetic support ticket responses through JSON parsing and strict validation. Add an unseen case that would be costly to route incorrectly.",
    ),
    criteria: msg(
      "Save the schema, test inputs, and observed decisions. Explain one rejected payload, the fallback, and when you would hand off to a person.",
    ),
    question: msg(
      "Which response was valid JSON but unsafe to route, and how did your validation change that decision?",
    ),
  },
  "feature-validation": {
    title: msg("Test an AI feature against its specification"),
    prompt: msg(
      "A support tool may suggest a reply only with permission, an approved reference and a score of at least 80. Otherwise it must request human review.",
    ),
    criteria: msg(
      "Write one acceptance criterion per condition. Compare the original and corrected rules on six fictional tickets. Add a new boundary test and record the results.",
    ),
    question: msg(
      "Which test exposed a requirement the implementation missed, and what would you check before releasing it?",
    ),
    starter: {
      path: "/resources/rolefoundry-acceptance-tests.py",
      label: msg("Download Python acceptance tests"),
      instructions: msg(
        "Run python3 rolefoundry-acceptance-tests.py locally. Complete your rule and add one test. The starter uses only the Python standard library.",
      ),
    },
  },
  "python-csv": {
    title: msg("Audit a CSV export with Python"),
    prompt: msg(
      "Check a fictional support queue. Keep one valid duration per ticket, flag bad rows and compare two ways to handle repeated IDs.",
    ),
    criteria: msg(
      "Save your script, a test you added and the total minutes under each rule. Explain which rule you would use and what information is missing.",
    ),
    question: msg(
      "How could a repeated ticket change your recommendation, and how would you tell a correction from a duplicate?",
    ),
    starter: {
      path: "/resources/rolefoundry-ticket-audit.py",
      label: msg("Download Python CSV starter"),
      instructions: msg(
        "Run python3 rolefoundry-ticket-audit.py with Python 3. No extra packages or downloads are needed. Add a test for an empty export.",
      ),
    },
  },
  "pytorch-classifier": {
    title: msg("Evaluate a PyTorch image classifier"),
    prompt: msg(
      "Train a small network on noisy images of horizontal and vertical stripes. Compare it with always predicting horizontal on the same 100 images.",
    ),
    criteria: msg(
      "Record the seed, split, settings and both scores. Inspect three errors, try one change on validation data and reserve the test set for the final model.",
    ),
    question: msg(
      "Which stripe direction did the model miss more often, and how would you check whether your change helped on unseen images?",
    ),
    starter: {
      path: "/resources/rolefoundry-pytorch-classifier.py",
      label: msg("Download PyTorch starter"),
      instructions: msg(
        "With Python and PyTorch installed, run python rolefoundry-pytorch-classifier.py on CPU. Compare settings on validation data. Add --test only for the final run.",
      ),
    },
  },
  "sql-analytics": {
    title: msg("Build a Data Analyst SQL report"),
    module: msg("Course 4, Module 4 · Preprocessing, validation, and joins with SQL"),
    source: {
      label: msg("NYC Taxi and Limousine Commission trip records and zone lookup"),
      url: "https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page",
    },
    starter: {
      path: "/resources/rolefoundry-taxi-starter.sql",
      label: msg("Download SQL starter"),
      instructions: msg(
        "Save the January 2026 yellow taxi Parquet file and the taxi zone CSV in the same folder. Run the starter with DuckDB to check the join and export chart data.",
      ),
    },
    prompt: msg(
      "Use one month of public yellow taxi trips. Join pickup zone IDs to the zone lookup, compare trip counts by borough and hour, and check for both unmatched IDs and zones labeled unknown.",
    ),
    criteria: msg(
      "Save the SQL query and one chart. In a one-page brief, name the source month, document the join check, recommend one shift to investigate and explain one limitation.",
    ),
    question: msg(
      "How did you check that the join did not inflate trip counts, and what would you verify before acting on your recommendation?",
    ),
  },
};
