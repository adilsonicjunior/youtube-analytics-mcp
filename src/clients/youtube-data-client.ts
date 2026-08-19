import type { OAuth2Client } from "google-auth-library";
import { google, type youtube_v3 } from "googleapis";

export function createYoutubeDataClient(auth: OAuth2Client): youtube_v3.Youtube {
  return google.youtube({ version: "v3", auth });
}
