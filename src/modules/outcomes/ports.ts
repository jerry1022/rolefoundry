import type { ApplicationPacket, PacketInput, PacketEdit, PacketPage } from "./model";
import type { OutcomeAttribution, OutcomePage } from "./analytics";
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
