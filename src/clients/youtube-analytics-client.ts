import type { OAuth2Client } from "google-auth-library";
import { google, type youtubeAnalytics_v2 } from "googleapis";

export function createYoutubeAnalyticsClient(auth: OAuth2Client): youtubeAnalytics_v2.Youtubeanalytics {
  return google.youtubeAnalytics({ version: "v2", auth });
}
