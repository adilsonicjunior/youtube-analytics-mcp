import type { OAuth2Client } from "google-auth-library";
import { google, type youtubereporting_v1 } from "googleapis";

export function createYoutubeReportingClient(auth: OAuth2Client): youtubereporting_v1.Youtubereporting {
  return google.youtubereporting({ version: "v1", auth });
}
