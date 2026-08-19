import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { getAuthenticatedClient, NotAuthenticatedError } from "./auth/oauth.js";
import { env } from "./config/env.js";
import { createYoutubeAnalyticsClient } from "./clients/youtube-analytics-client.js";
import { createYoutubeDataClient } from "./clients/youtube-data-client.js";
import { createYoutubeReportingClient } from "./clients/youtube-reporting-client.js";
import { AnalyticsService } from "./services/analytics-service.js";
import { ChannelService } from "./services/channel-service.js";
import { ReachService } from "./services/reach-service.js";
import { VideoService } from "./services/video-service.js";
import { registerAudienceBreakdownTool } from "./tools/audience-breakdown.js";
import { registerChannelOverviewTool } from "./tools/channel-overview.js";
import { registerComparePeriodsTool } from "./tools/compare-periods.js";
import { registerCustomReportTool } from "./tools/custom-report.js";
import { registerDailyPerformanceTool } from "./tools/daily-performance.js";
import { registerImpressionsAndCtrTool } from "./tools/impressions-and-ctr.js";
import { registerListVideosTool } from "./tools/list-videos.js";
import { registerRevenueAnalyticsTool } from "./tools/revenue-analytics.js";
import { registerTopVideosTool } from "./tools/top-videos.js";
import { registerTrafficSourcesTool } from "./tools/traffic-sources.js";
import { registerVideoAnalyticsTool } from "./tools/video-analytics.js";

const server = new McpServer({
  name: "youtube-analytics-mcp",
  version: "0.1.0",
});

server.registerTool(
  "health_check",
  {
    title: "Health Check",
    description:
      "Returns the current status and version of the YouTube Analytics MCP server. Use this to verify the server is running and reachable.",
    inputSchema: {},
  },
  async () => ({
    content: [
      {
        type: "text",
        text: JSON.stringify({ status: "ok", version: "0.1.0" }),
      },
    ],
  }),
);

let authClient;
try {
  authClient = await getAuthenticatedClient();
} catch (error) {
  if (error instanceof NotAuthenticatedError) {
    console.error(`[youtube-analytics-mcp] ${error.message}`);
    process.exit(1);
  }
  throw error;
}

const youtube = createYoutubeDataClient(authClient);
const youtubeAnalytics = createYoutubeAnalyticsClient(authClient);
const youtubeReporting = createYoutubeReportingClient(authClient);

const channelService = new ChannelService(youtube);
const videoService = new VideoService(youtube);
const analyticsService = new AnalyticsService(youtubeAnalytics, env.revenueCurrency);
const reachService = new ReachService(youtubeReporting, authClient);

const channel = await channelService.getAuthenticatedChannel();
console.error(`[youtube-analytics-mcp] Authenticated as channel: ${channel.title}`);

registerChannelOverviewTool(server, analyticsService);
registerVideoAnalyticsTool(server, analyticsService, videoService);
registerDailyPerformanceTool(server, analyticsService);
registerImpressionsAndCtrTool(server, reachService);
registerListVideosTool(server, videoService, channel.uploadsPlaylistId);
registerTopVideosTool(server, analyticsService, videoService, reachService);
registerTrafficSourcesTool(server, analyticsService);
registerAudienceBreakdownTool(server, analyticsService);
registerRevenueAnalyticsTool(server, analyticsService);
registerComparePeriodsTool(server, analyticsService);
registerCustomReportTool(server, analyticsService);

const transport = new StdioServerTransport();
await server.connect(transport);
