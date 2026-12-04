"use client";
import {
  createShareClient,
  createPacketClient,
  createProjectClient,
  createPublicShareClient,
} from "@/modules/outcomes/adapters/http-client";
import { SharingScreen } from "./sharing-screen";
import { PublicEvidenceScreen } from "./public-evidence-screen";
const client = createShareClient(),
  packets = createPacketClient(),
  projects = createProjectClient(),
  publicClient = createPublicShareClient();
export function SharingWorkspace() {
  return <SharingScreen client={client} packets={packets} projects={projects} />;
}
export function PublicEvidenceWorkspace() {
  return <PublicEvidenceScreen client={publicClient} />;
}
