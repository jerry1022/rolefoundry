import type { ApplicationPacket, PacketInput, PacketEdit, PacketPage } from "./model";
import type { OutcomeAttribution, OutcomePage } from "./analytics";
import type { ProjectPage, PortfolioProject, ProjectEdit, projectCreateSchema } from "./projects";
import type { z } from "zod";
import type { ShareInput, SharePage, ShareResult, EvidenceShare, PublicShare } from "./sharing";
import type {
  FeedbackPage,
  InterviewFeedbackInput,
  InterviewFeedbackEdit,
  InterviewFeedbackRecord,
  FeedbackPracticeInput,
  feedbackPracticeResult,
} from "./feedback";
export interface FeedbackClient {
  list(): Promise<FeedbackPage>;
  create(
    input: InterviewFeedbackInput,
    key: string,
    expectedOwnerId?: string,
  ): Promise<InterviewFeedbackRecord>;
  edit(id: string, input: InterviewFeedbackEdit): Promise<InterviewFeedbackRecord>;
  practice(
    id: string,
    input: FeedbackPracticeInput,
    key: string,
  ): Promise<z.infer<typeof feedbackPracticeResult>>;
  remove(id: string, expectedRevision: number): Promise<{ deleted: true }>;
}
export interface ShareClient {
  list(): Promise<SharePage>;
  create(input: ShareInput, key: string): Promise<ShareResult>;
  rotate(id: string, expectedRevision: number): Promise<ShareResult>;
  revoke(id: string, expectedRevision: number): Promise<EvidenceShare>;
  remove(id: string, expectedRevision: number): Promise<{ deleted: true }>;
}
export interface PublicShareClient {
  read(token: string): Promise<PublicShare>;
}
export interface ProjectClient {
  list(): Promise<ProjectPage>;
  create(input: z.infer<typeof projectCreateSchema>, key: string): Promise<PortfolioProject>;
  edit(id: string, input: ProjectEdit): Promise<PortfolioProject>;
  remove(id: string, expectedRevision: number): Promise<{ deleted: true }>;
}
export interface OutcomeClient {
  list(): Promise<OutcomePage>;
  edit(id: string, input: OutcomeAttribution): Promise<OutcomePage>;
}
export interface PacketClient {
  list(): Promise<PacketPage>;
  create(input: PacketInput, key: string): Promise<ApplicationPacket>;
  edit(id: string, input: PacketEdit): Promise<ApplicationPacket>;
  remove(id: string, expectedRevision: number): Promise<{ deleted: true }>;
}
