import type { Actor } from "../identity/core";
import type {
  Application,
  ApplicationPage,
  ApplicationSearch,
  ApplicationStudyUpdate,
  EventPage,
  TrackInput,
  ExternalTrackInput,
  EditInput,
  FollowUpInput,
  FollowUpEdit,
  ResumeChoicePage,
} from "./model";
export interface ApplicationRepository {
  resumeChoices(cursor?: string): Promise<ResumeChoicePage>;
  list(cursor?: string, search?: ApplicationSearch): Promise<ApplicationPage>;
  find(id: string): Promise<Application>;
  findByRole(jobId: string): Promise<Application | null>;
  events(id: string, cursor?: string): Promise<EventPage>;
  track(input: TrackInput, key: string): Promise<Application>;
  trackExternal(input: ExternalTrackInput, key: string): Promise<Application>;
  edit(id: string, input: EditInput): Promise<Application>;
  updateStudy(id: string, input: ApplicationStudyUpdate): Promise<Application>;
  newCycle(id: string, expectedRevision: number, key: string): Promise<Application>;
  addFollowUp(id: string, input: FollowUpInput, key: string): Promise<Application>;
  editFollowUp(id: string, followUpId: string, input: FollowUpEdit): Promise<Application>;
  removeFollowUp(id: string, followUpId: string, expectedRevision: number): Promise<Application>;
  remove(id: string, expectedRevision: number): Promise<{ deleted: true }>;
}
export interface ApplicationAuthorization {
  authorize(actor: Actor, action: string, ownerId?: string): Promise<void>;
}
/** Browser client and persistence share use-case contracts, never a database query surface. */
export interface ApplicationClient extends ApplicationRepository {}
