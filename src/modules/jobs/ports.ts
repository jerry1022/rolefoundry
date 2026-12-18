import type { Actor } from "../identity/core";
import type {
  JobQuery,
  CatalogPage,
  PublishedJob,
  BookmarkPage,
  JobDraft,
  JobTranslationInput,
  JobTranslationRemoval,
} from "./model";
import type { employerCheckAdminSchema, EmployerPosting } from "./employer-posting";
import type { z } from "zod";
import type { sourcePolicySchema, sourceLinkSchema } from "./model";
import type { CompanySnapshot } from "./company-snapshot";
export interface CatalogRepository {
  directory?(requiredSkill?: string): Promise<CompanySnapshot | null>;
  recent(limit: number): Promise<PublishedJob[]>;
  list(query: JobQuery): Promise<CatalogPage>;
  find(id: string): Promise<PublishedJob>;
}
export interface BookmarkRepository {
  list(query: { limit: number; cursor?: string }): Promise<BookmarkPage>;
  save(jobId: string): Promise<{ revision: number }>;
  remove(jobId: string): Promise<{ revision: number }>;
}
export interface CatalogAuthorization {
  authorize(actor: Actor, action: string, ownerId?: string): Promise<void>;
}
export interface CatalogAdminRepository {
  source(input: z.infer<typeof sourcePolicySchema>): Promise<{ id: string }>;
  sourceStatus(id: string, status: "active" | "revoked"): Promise<void>;
  create(input: {
    job: JobDraft;
    source: z.infer<typeof sourceLinkSchema>;
  }): Promise<{ id: string; revision: number }>;
  revise(
    id: string,
    expectedRevision: number,
    job: JobDraft,
  ): Promise<{ id: string; revision: number }>;
  link(id: string, source: z.infer<typeof sourceLinkSchema>): Promise<void>;
  transition(
    id: string,
    expectedRevision: number,
    status: "draft" | "review" | "published" | "expired" | "rejected",
  ): Promise<{ id: string; revision: number }>;
  observe(
    id: string,
    event: "confirmed_active" | "confirmed_closed" | "network_failure",
  ): Promise<void>;
  readEmployerPosting(
    sourceLinkId: string,
  ): Promise<z.infer<typeof employerCheckAdminSchema> | null>;
  setEmployerPosting(
    sourceLinkId: string,
    jobId: string,
    posting: EmployerPosting | null,
  ): Promise<z.infer<typeof employerCheckAdminSchema> | null>;
  translate(id: string, input: JobTranslationInput): Promise<void>;
  removeTranslation(id: string, input: JobTranslationRemoval): Promise<void>;
}
export interface EmployerPostingClient {
  read(sourceLinkId: string): Promise<z.infer<typeof employerCheckAdminSchema> | null>;
  save(
    sourceLinkId: string,
    jobId: string,
    url: string | null,
  ): Promise<z.infer<typeof employerCheckAdminSchema> | null>;
}
export interface CatalogTranslationClient {
  translate(id: string, input: JobTranslationInput): Promise<void>;
  removeTranslation(id: string, input: JobTranslationRemoval): Promise<void>;
}
export interface CatalogClient {
  list(query: JobQuery, signal?: AbortSignal): Promise<CatalogPage>;
  find(id: string, signal?: AbortSignal): Promise<PublishedJob>;
}
export interface BookmarkClient extends BookmarkRepository {}
