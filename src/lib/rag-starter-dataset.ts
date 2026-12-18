import { msg } from "./message-key";

const sourceDocuments = {
  "loan-periods": {
    title: msg("Loan periods"),
    passages: [
      msg("Visitors can borrow one camera kit for three days."),
      msg("Audio kits can be borrowed for seven days."),
      msg("A loan can be renewed once before it is due if nobody else has reserved the kit."),
    ],
  },
  collection: {
    title: msg("Collecting a reservation"),
    passages: [
      msg("Collect reserved kits from the second-floor equipment desk."),
      msg("Bring your confirmation code and a photo ID."),
      msg("Unclaimed reservations are released after 24 hours."),
    ],
  },
  returns: {
    title: msg("Returning a kit"),
    passages: [
      msg("Return kits to the equipment desk during opening hours."),
      msg("Put all lenses and cables back in the labelled case."),
      msg(
        "If the desk is closed, keep the kit until the next open day and email the equipment desk within one day of the due time.",
      ),
    ],
  },
} as const;
type DocumentId = keyof typeof sourceDocuments;

const questions = [
  {
    question: msg("How long can a visitor borrow one camera kit?"),
    source: { documentId: "loan-periods", passage: 0 },
  },
  {
    question: msg("How long can someone borrow an audio kit?"),
    source: { documentId: "loan-periods", passage: 1 },
  },
  {
    question: msg("Where should someone collect a reserved kit?"),
    source: { documentId: "collection", passage: 0 },
  },
  {
    question: msg("What should someone bring to collect their reservation?"),
    source: { documentId: "collection", passage: 1 },
  },
  {
    question: msg("What should a borrower do if the equipment desk is closed when the kit is due?"),
    source: { documentId: "returns", passage: 2 },
  },
  {
    question: msg("How much does it cost to replace a missing camera?"),
    source: null,
  },
] as const satisfies readonly {
  question: string;
  source: { documentId: DocumentId; passage: number } | null;
}[];

export function ragStarterDataset(locale: string, translate: (value: string) => string) {
  return {
    format: "rolefoundry-rag-starter",
    version: 1,
    locale,
    fictional: true,
    documents: Object.entries(sourceDocuments).map(([id, { title, passages }]) => ({
      id,
      title: translate(title),
      text: passages.map((passage) => translate(passage)).join("\n"),
    })),
    cases: questions.map(({ question, source }, index) => ({
      id: index + 1,
      question: translate(question),
      expected: source ? "supported" : "abstained",
      reference: source
        ? {
            documentId: source.documentId,
            passage: translate(sourceDocuments[source.documentId].passages[source.passage]),
          }
        : null,
    })),
  } as const;
}
