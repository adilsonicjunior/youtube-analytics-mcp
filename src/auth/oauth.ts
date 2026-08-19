import { google } from "googleapis";
import type { OAuth2Client } from "google-auth-library";
import { env } from "../config/env.js";
import { loadTokens, saveTokens } from "./token-store.js";

export function createOAuthClient(redirectUri: string): OAuth2Client {
  return new google.auth.OAuth2(env.googleClientId, env.googleClientSecret, redirectUri);
}

export class NotAuthenticatedError extends Error {
  constructor() {
    super("Not authenticated. Run `npm run auth` to authenticate with Google.");
    this.name = "NotAuthenticatedError";
  }
}

export async function getAuthenticatedClient(): Promise<OAuth2Client> {
  const tokens = loadTokens();
  if (!tokens?.refresh_token) {
    throw new NotAuthenticatedError();
  }

  const client = createOAuthClient("");
  client.setCredentials(tokens);

  client.on("tokens", (newTokens) => {
    saveTokens({ ...tokens, ...newTokens });
  });

  return client;
}
