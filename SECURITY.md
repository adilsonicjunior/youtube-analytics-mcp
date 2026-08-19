# Security

This is a local, single-user, read-only MCP server. It runs on your machine, talks only to Google's APIs, and has no network listener except a one-shot, loopback-only OAuth callback during `npm run auth`. This document describes the threat model and how the codebase was reviewed against the [OWASP Top 10](https://owasp.org/www-project-top-ten/).

## What this server can and cannot do

- **Cannot**: edit, upload, publish, delete, or change anything on your channel. Every Google API call this server makes is read-only by scope (`youtube.readonly`, `yt-analytics.readonly`, `yt-analytics-monetary.readonly`).
- **Can**: read your channel's Analytics, video metadata, and (via a separate async bulk-report job) thumbnail impressions/CTR.

## Secrets and where they live

| Secret | Location | Protection |
|---|---|---|
| OAuth Client ID/Secret | `.env` in the project root | File permissions `600` (owner read/write only), `.gitignore`d |
| OAuth refresh token | `~/.youtube-analytics-mcp/token.json` | File permissions `600`, directory `700`, outside the repo entirely |
| Reach-report cache | `~/.youtube-analytics-mcp/reach-cache.json` | Same as above; contains only aggregated impression/CTR numbers, not credentials |

No secret is ever logged. Server logs go to stderr only (stdout is reserved for the MCP protocol) and contain nothing beyond the channel title and generic status/error messages.

**If you believe your Client Secret or refresh token has leaked**, revoke access immediately at [myaccount.google.com/permissions](https://myaccount.google.com/permissions), then rotate the Client Secret in Google Cloud Console (APIs & Services → Credentials) and update `.env`.

## OWASP Top 10 (2021) — how each applies here

**A01 Broken Access Control** — The OAuth callback server binds to `127.0.0.1` only (never `0.0.0.0`), is torn down immediately after handling one request, and times out after 5 minutes if unused. A random `state` parameter is validated on every callback so a second local process can't race it with a forged authorization code.

**A02 Cryptographic Failures** — All Google API traffic is HTTPS (enforced by `googleapis`/`fetch`, no custom TLS bypass anywhere). Secrets at rest use restrictive file permissions rather than encryption; see "Trade-offs" below.

**A03 Injection** — `video_id` is validated everywhere against YouTube's exact ID format (`/^[A-Za-z0-9_-]{11}$/`) before being interpolated into an Analytics API filter string, preventing filter-clause injection. `run_custom_report` restricts metrics/dimensions to an explicit allowlist — arbitrary strings never reach the Google API.

**A04 Insecure Design** — The OAuth flow uses PKCE (`S256` code challenge), which is required practice for installed/desktop apps and protects against authorization code interception even on a shared machine.

**A05 Security Misconfiguration** — `.env`, tokens, and the reach cache are all gitignored and permission-restricted. `.env.example` ships with placeholders only, never real values.

**A06 Vulnerable and Outdated Components** — `npm audit` reports 0 known vulnerabilities as of this writing; `package-lock.json` is committed for reproducible installs.

**A07 Identification and Authentication Failures** — Token refresh is handled by Google's own `google-auth-library`, not custom code. See "Trade-offs" for the OS-keychain question.

**A08 Software and Data Integrity Failures** — Dependencies are lockfile-pinned. No dynamic code execution (`eval`, etc.) anywhere in the codebase.

**A09 Security Logging and Monitoring Failures** — Not heavily applicable to a single-user local CLI tool; out of scope by design (see Trade-offs).

**A10 Server-Side Request Forgery (SSRF)** — The bulk-report downloader validates that the download URL's host is `googleapis.com` (or a subdomain) before ever sending it the OAuth bearer token — defense-in-depth even though that URL originates from an authenticated Google API response, not user input.

## Trade-offs (deliberately not done, and why)

- **No OS keychain integration** (macOS Keychain / libsecret / Credential Manager). File-permission-protected JSON is the same pattern used by `gcloud` and `gh` CLI. Keychain integration is a reasonable future upgrade but adds a native dependency for a single-user local tool — flagged here rather than silently skipped.
- **No structured audit logging.** This is a personal tool with one user (you) and no remote attack surface beyond the OAuth callback window; a full audit trail wasn't judged worth the added complexity.

## Reporting a problem

If you find a real vulnerability in this code, please open an issue (or, if it involves how OAuth tokens could leak, consider reaching out privately first via the contact info on the repo owner's GitHub profile).
