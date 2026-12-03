import "server-only";
import { createClient } from "@supabase/supabase-js";
import { identityConfig, identityContext } from "../../identity/server";
import { safeDatabaseError } from "../../platform/database-errors";
import { ProfileError } from "../model";
import { showcaseContent, showcaseMutation, showcaseSchema } from "../showcase";
import { privateHeaders, readJsonBody, requireSameOrigin } from "../../platform/http";
import { z } from "zod";
export async function showcaseHttp(request: Request, action: string[], requestId: string) {
  const headers = privateHeaders(requestId);
  if (action.length === 3 && action[1] === "public" && request.method === "GET") {
    const token = z.uuid().safeParse(action[2]);
    if (!token.success) throw new ProfileError("RF_NOT_FOUND", 404);
    const config = identityConfig();
    const client = createClient(config.url, config.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.rpc("profile_showcase_public", { p_token: token.data });
    if (error) throw safeDatabaseError(error);
    if (!data) throw new ProfileError("RF_NOT_FOUND", 404);
    return Response.json({ data: showcaseContent.parse(data) }, { headers });
  }
  const identity = await identityContext();
  requireSameOrigin(request, identity.config.appOrigin);
  await identity.service.currentActor();
  if (action.length !== 1) throw new ProfileError("RF_NOT_FOUND", 404);
  if (request.method === "GET") {
    const { data, error } = await identity.client.rpc("profile_showcase_read");
    if (error) throw safeDatabaseError(error);
    return Response.json({ data: showcaseSchema.parse(data) }, { headers });
  }
  if (request.method === "POST") {
    const input = await readJsonBody(request, showcaseMutation);
    const { data, error } = await identity.client.rpc("profile_showcase_save", { p_input: input });
    if (error) throw safeDatabaseError(error);
    return Response.json({ data: showcaseSchema.parse(data) }, { headers });
  }
  throw new ProfileError("RF_NOT_FOUND", 404);
}
