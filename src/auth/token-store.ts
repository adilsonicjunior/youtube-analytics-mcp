import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Credentials } from "google-auth-library";

const STORE_DIR = path.join(os.homedir(), ".youtube-analytics-mcp");
const STORE_PATH = path.join(STORE_DIR, "token.json");

export function saveTokens(tokens: Credentials): void {
  fs.mkdirSync(STORE_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(STORE_PATH, JSON.stringify(tokens, null, 2), { mode: 0o600 });
}

export function loadTokens(): Credentials | null {
  if (!fs.existsSync(STORE_PATH)) {
    return null;
  }
  const raw = fs.readFileSync(STORE_PATH, "utf-8");
  return JSON.parse(raw) as Credentials;
}

export function clearTokens(): void {
  if (fs.existsSync(STORE_PATH)) {
    fs.rmSync(STORE_PATH);
  }
}
