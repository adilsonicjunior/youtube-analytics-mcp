import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const STORE_DIR = path.join(os.homedir(), ".youtube-analytics-mcp");
const STORE_PATH = path.join(STORE_DIR, "reach-cache.json");

export interface ReachMetrics {
  impressions: number;
  ctr: number;
}

export interface ReachCacheFile {
  jobId: string | null;
  lastSyncTime: string | null;
  byDate: Record<string, Record<string, ReachMetrics>>;
}

function emptyCache(): ReachCacheFile {
  return { jobId: null, lastSyncTime: null, byDate: {} };
}

export function loadReachCache(): ReachCacheFile {
  if (!fs.existsSync(STORE_PATH)) {
    return emptyCache();
  }
  try {
    return JSON.parse(fs.readFileSync(STORE_PATH, "utf-8")) as ReachCacheFile;
  } catch {
    return emptyCache();
  }
}

export function saveReachCache(cache: ReachCacheFile): void {
  fs.mkdirSync(STORE_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(STORE_PATH, JSON.stringify(cache, null, 2), { mode: 0o600 });
}
