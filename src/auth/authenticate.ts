import { randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import http from "node:http";
import { CodeChallengeMethod, type OAuth2Client } from "google-auth-library";
import { google } from "googleapis";
import { SCOPES } from "../config/scopes.js";
import { createOAuthClient, getAuthenticatedClient, NotAuthenticatedError } from "./oauth.js";
import { saveTokens } from "./token-store.js";

const CALLBACK_TIMEOUT_MS = 5 * 60 * 1000;

async function fetchChannelTitle(auth: OAuth2Client): Promise<string> {
  const youtube = google.youtube({ version: "v3", auth });
  const res = await youtube.channels.list({ mine: true, part: ["snippet"] });
  const title = res.data.items?.[0]?.snippet?.title;
  if (!title) {
    throw new Error("Authenticated, but no channel was found for this Google account.");
  }
  return title;
}

async function printStatus(): Promise<void> {
  try {
    const client = await getAuthenticatedClient();
    const title = await fetchChannelTitle(client);
    console.log("Authenticated");
    console.log(`Channel: ${title}`);
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      console.log("Not authenticated. Run `npm run auth` first.");
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

interface AuthorizationResult {
  code: string;
  redirectUri: string;
}

/**
 * Binds an ephemeral loopback-only HTTP server and waits for Google's OAuth
 * redirect. Uses PKCE (defends against authorization code interception) and
 * a random `state` value (defends against a second local process racing the
 * callback with a forged code) — both are required for a public installed-app
 * flow, not just nice-to-haves.
 */
function waitForAuthorizationCode(client: OAuth2Client, codeChallenge: string, state: string): Promise<AuthorizationResult> {
  return new Promise((resolve, reject) => {
    let redirectUri = "";
    let settled = false;

    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      server.close();
      reject(new Error("Timed out waiting for Google sign-in to complete."));
    }, CALLBACK_TIMEOUT_MS);

    const server = http.createServer((req, res) => {
      const url = new URL(req.url ?? "", "http://127.0.0.1");
      if (url.pathname !== "/oauth/callback") {
        res.writeHead(404).end();
        return;
      }
      if (settled) {
        res.writeHead(410).end();
        return;
      }

      const authCode = url.searchParams.get("code");
      const errorParam = url.searchParams.get("error");
      const returnedState = url.searchParams.get("state");

      if (!errorParam && returnedState !== state) {
        res.writeHead(400, { "Content-Type": "text/html" });
        res.end("<h1>Authentication failed</h1><p>State mismatch — request rejected.</p>");
        settled = true;
        clearTimeout(timeout);
        server.close();
        reject(new Error("OAuth state mismatch: the callback did not match the request that was sent."));
        return;
      }

      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(
        errorParam
          ? "<h1>Authentication failed</h1><p>You can close this tab.</p>"
          : "<h1>Authentication complete</h1><p>You can close this tab and return to the terminal.</p>",
      );

      settled = true;
      clearTimeout(timeout);
      server.close();

      if (errorParam) {
        reject(new Error(`Google returned an error: ${errorParam}`));
      } else if (!authCode) {
        reject(new Error("No authorization code received from Google."));
      } else {
        resolve({ code: authCode, redirectUri });
      }
    });

    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (typeof address === "string" || address === null) {
        reject(new Error("Failed to bind local OAuth callback server."));
        return;
      }

      redirectUri = `http://127.0.0.1:${address.port}/oauth/callback`;
      const authUrl = client.generateAuthUrl({
        access_type: "offline",
        prompt: "consent",
        scope: SCOPES,
        redirect_uri: redirectUri,
        code_challenge: codeChallenge,
        code_challenge_method: CodeChallengeMethod.S256,
        state,
      });

      console.log("Opening browser for Google sign-in...");
      console.log(`If it doesn't open automatically, visit:\n${authUrl}\n`);
      execFile("open", [authUrl], (err) => {
        if (err) {
          console.log("Could not open the browser automatically. Use the URL above.");
        }
      });
    });
  });
}

async function runAuthFlow(): Promise<void> {
  const client = createOAuthClient("");
  const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
  if (!codeChallenge) {
    throw new Error("Failed to generate a PKCE code challenge.");
  }
  const state = randomBytes(16).toString("hex");

  const { code, redirectUri } = await waitForAuthorizationCode(client, codeChallenge, state);

  const { tokens } = await client.getToken({ code, redirect_uri: redirectUri, codeVerifier });
  if (!tokens.refresh_token) {
    throw new Error(
      "Google did not return a refresh token. Revoke access at https://myaccount.google.com/permissions and run `npm run auth` again.",
    );
  }

  saveTokens(tokens);
  client.setCredentials(tokens);

  const title = await fetchChannelTitle(client);
  console.log("Authentication successful.");
  console.log(`Channel: ${title}`);
}

const isStatus = process.argv.includes("--status");

if (isStatus) {
  await printStatus();
} else {
  await runAuthFlow();
}
