#!/usr/bin/env bun
/**
 * TabBack release tool — build, validate and publish to the Chrome Web Store (API v2).
 * Dev tooling only: the extension itself still has no build step and no dependencies.
 *
 *   bun scripts/release.ts build              validate manifest + zip into dist/
 *   bun scripts/release.ts bump <patch|minor|major>   bump manifest version, commit, tag
 *   bun scripts/release.ts status             show what the store has (published / in review)
 *   bun scripts/release.ts publish [--staged] upload dist zip and submit for review
 *
 * Env for status/publish:
 *   CWS_PUBLISHER_ID, CWS_EXTENSION_ID
 *   CWS_SERVICE_ACCOUNT_JSON (service account key JSON)  — or CWS_ACCESS_TOKEN (pre-minted token)
 */
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const DIST = join(ROOT, "dist");
const API = "https://chromewebstore.googleapis.com";
const SCOPE = "https://www.googleapis.com/auth/chromewebstore";
const PACKAGE_PATHS = ["manifest.json", "LICENSE", "icons", "src"];

type Manifest = Record<string, any> & { version: string };

function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

function readManifest(): Manifest {
  return JSON.parse(readFileSync(join(ROOT, "manifest.json"), "utf8"));
}

function zipPath(version: string) {
  return join(DIST, `tabback-${version}.zip`);
}

/** Chrome versions are 1-4 dot-separated integers, each 0-65535. */
function parseVersion(v: string): number[] {
  if (!/^\d+(\.\d+){0,3}$/.test(v)) fail(`"${v}" is not a valid Chrome extension version`);
  const parts = v.split(".").map(Number);
  if (parts.some((n) => n > 65535)) fail(`"${v}" has a part above 65535`);
  return parts;
}

function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a), pb = parseVersion(b);
  for (let i = 0; i < 4; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

function run(cmd: string[], cwd = ROOT): string {
  const p = Bun.spawnSync(cmd, { cwd, stdout: "pipe", stderr: "pipe" });
  if (p.exitCode !== 0) fail(`${cmd.join(" ")} failed:\n${p.stderr.toString()}`);
  return p.stdout.toString();
}

// ─── build ────────────────────────────────────────────────────────────────────

function validate(m: Manifest) {
  const errors: string[] = [];
  if (m.manifest_version !== 3) errors.push("manifest_version must be 3");
  parseVersion(m.version);

  const referenced = new Set<string>();
  if (m.background?.service_worker) referenced.add(m.background.service_worker);
  if (m.action?.default_popup) referenced.add(m.action.default_popup);
  for (const p of Object.values<string>(m.icons ?? {})) referenced.add(p);
  for (const p of Object.values<string>(m.action?.default_icon ?? {})) referenced.add(p);

  // Files the popup HTML pulls in (relative src/href only).
  if (m.action?.default_popup) {
    const popup = m.action.default_popup as string;
    const dir = popup.includes("/") ? popup.slice(0, popup.lastIndexOf("/") + 1) : "";
    const html = readFileSync(join(ROOT, popup), "utf8");
    for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (!/^[a-z]+:/i.test(ref) && !ref.startsWith("#")) referenced.add(dir + ref);
    }
  }

  for (const p of referenced) {
    if (!PACKAGE_PATHS.some((root) => p === root || p.startsWith(root + "/"))) {
      errors.push(`${p} is referenced but sits outside the packaged paths (${PACKAGE_PATHS.join(", ")})`);
    } else if (!existsSync(join(ROOT, p))) {
      errors.push(`${p} is referenced in the manifest/popup but does not exist`);
    }
  }

  // The extension promises no network access: nothing packaged may load remote fonts, styles or scripts.
  const remoteLoad = /@import\s+url\(\s*["']?https?:|url\(\s*["']?https?:|<(?:script|link)[^>]+(?:src|href)="https?:|\bfetch\(|XMLHttpRequest/;
  for (const file of new Bun.Glob("src/**/*.{css,js,html}").scanSync(ROOT)) {
    const line = readFileSync(join(ROOT, file), "utf8").split("\n").findIndex((l) => remoteLoad.test(l));
    if (line !== -1) errors.push(`${file}:${line + 1} loads something from the network`);
  }

  // A tag build must ship exactly the version it is tagged with.
  if (process.env.GITHUB_REF_TYPE === "tag") {
    const tag = process.env.GITHUB_REF_NAME ?? "";
    if (tag !== `v${m.version}`) errors.push(`tag ${tag} does not match manifest version v${m.version}`);
  }

  if (errors.length) fail(`validation failed:\n  - ${errors.join("\n  - ")}`);
}

function build(): string {
  const m = readManifest();
  validate(m);
  mkdirSync(DIST, { recursive: true });
  const out = zipPath(m.version);
  rmSync(out, { force: true });
  run(["zip", "-r", "-X", "-q", out, ...PACKAGE_PATHS, "-x", "*.DS_Store"]);
  const listing = run(["unzip", "-Z1", out]).trim().split("\n");
  console.log(`✓ built ${out} (${(statSync(out).size / 1024).toFixed(1)} KB, ${listing.length} entries)`);
  return out;
}

// ─── bump ─────────────────────────────────────────────────────────────────────

function bump(level: string) {
  if (!["patch", "minor", "major"].includes(level)) fail("bump needs patch, minor or major");
  if (run(["git", "status", "--porcelain"]).trim()) fail("working tree is dirty — commit first");
  const m = readManifest();
  const [major = 0, minor = 0, patch = 0] = parseVersion(m.version);
  const next =
    level === "major" ? `${major + 1}.0.0` : level === "minor" ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;
  m.version = next;
  writeFileSync(join(ROOT, "manifest.json"), JSON.stringify(m, null, 2) + "\n");
  run(["git", "commit", "-q", "-am", `Release v${next}`]);
  run(["git", "tag", "-a", `v${next}`, "-m", `TabBack v${next}`]);
  console.log(`✓ v${next} committed and tagged. Ship it with:  git push --follow-tags`);
}

// ─── Chrome Web Store API ─────────────────────────────────────────────────────

async function accessToken(): Promise<string> {
  if (process.env.CWS_ACCESS_TOKEN) return process.env.CWS_ACCESS_TOKEN;
  const raw = process.env.CWS_SERVICE_ACCOUNT_JSON;
  if (!raw) fail("set CWS_SERVICE_ACCOUNT_JSON (service account key) or CWS_ACCESS_TOKEN");

  const sa = JSON.parse(raw);
  const aud: string = sa.token_uri ?? "https://oauth2.googleapis.com/token";
  const now = Math.floor(Date.now() / 1000);
  const b64u = (x: string | ArrayBuffer) =>
    Buffer.from(typeof x === "string" ? x : new Uint8Array(x)).toString("base64url");
  const unsigned =
    b64u(JSON.stringify({ alg: "RS256", typ: "JWT" })) +
    "." +
    b64u(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud, iat: now, exp: now + 3600 }));
  const der = Buffer.from(sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, ""), "base64");
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));

  const res = await fetch(aud, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${b64u(sig)}`,
    }),
  });
  const body = await res.json();
  if (!res.ok || !body.access_token) fail(`token exchange failed (${res.status}): ${JSON.stringify(body)}`);
  return body.access_token;
}

function itemPath(): string {
  const pub = process.env.CWS_PUBLISHER_ID, item = process.env.CWS_EXTENSION_ID;
  if (!pub || !item) fail("set CWS_PUBLISHER_ID and CWS_EXTENSION_ID");
  return `publishers/${pub}/items/${item}`;
}

async function api(token: string, method: string, url: string, body?: BodyInit, json = false): Promise<any> {
  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  if (json) headers["content-type"] = "application/json";
  const res = await fetch(url, { method, headers, body });
  const text = await res.text();
  if (!res.ok) fail(`${method} ${url.replace(/publishers\/[^/]+/, "publishers/…")} → ${res.status}\n${text}`);
  return text ? JSON.parse(text) : {};
}

const fetchStatus = (t: string) => api(t, "GET", `${API}/v2/${itemPath()}:fetchStatus`);

function describe(rev: any): string {
  if (!rev) return "none";
  const versions = (rev.distributionChannels ?? []).map((c: any) => `${c.crxVersion} @ ${c.deployPercentage ?? 100}%`);
  return `${rev.state}${versions.length ? ` (${versions.join(", ")})` : ""}`;
}

async function status() {
  const s = await fetchStatus(await accessToken());
  console.log(`published: ${describe(s.publishedItemRevisionStatus)}`);
  console.log(`submitted: ${describe(s.submittedItemRevisionStatus)}`);
  if (s.lastAsyncUploadState) console.log(`last upload: ${s.lastAsyncUploadState}`);
  if (s.warned) console.log("⚠ item has a policy WARNING — check the developer dashboard");
  if (s.takenDown) console.log("✗ item has been TAKEN DOWN — check the developer dashboard");
}

async function publish(staged: boolean) {
  const { version } = readManifest();
  const zip = zipPath(version);
  if (!existsSync(zip)) fail(`${zip} not found — run build first`);
  const token = await accessToken();

  // Pre-flight: refuse anything the store would bounce, with a clearer message than the API gives.
  const s = await fetchStatus(token);
  const live = s.publishedItemRevisionStatus?.distributionChannels?.[0]?.crxVersion;
  if (live && compareVersions(version, live) <= 0) fail(`manifest version ${version} is not above the live ${live}`);
  if (s.submittedItemRevisionStatus?.state === "PENDING_REVIEW") {
    fail(`a submission is already in review: ${describe(s.submittedItemRevisionStatus)}. Wait, or cancel it in the dashboard.`);
  }

  console.log(`→ uploading ${zip}`);
  const up = await api(token, "POST", `${API}/upload/v2/${itemPath()}:upload`, Bun.file(zip));
  let state: string = up.uploadState;
  for (let i = 0; /IN_PROGRESS/.test(state) && i < 24; i++) {
    await Bun.sleep(5000);
    state = (await fetchStatus(token)).lastAsyncUploadState;
  }
  if (state !== "SUCCEEDED") fail(`upload ended in state ${state}: ${JSON.stringify(up)}`);
  console.log(`✓ uploaded ${up.crxVersion ?? version}`);

  const pub = await api(
    token,
    "POST",
    `${API}/v2/${itemPath()}:publish`,
    JSON.stringify({ publishType: staged ? "STAGED_PUBLISH" : "DEFAULT_PUBLISH" }),
    true,
  );
  console.log(`✓ submitted v${version} → ${pub.state}${staged ? " (staged: publish from the dashboard once approved)" : ""}`);
  if (pub.warningInfo) console.log(`⚠ warnings: ${JSON.stringify(pub.warningInfo)}`);

  if (process.env.GITHUB_STEP_SUMMARY) {
    writeFileSync(process.env.GITHUB_STEP_SUMMARY, `### TabBack v${version}\nSubmitted to the Chrome Web Store: **${pub.state}**\n`, {
      flag: "a",
    });
  }
}

// ─── CLI ──────────────────────────────────────────────────────────────────────

const [cmd, arg] = process.argv.slice(2);
switch (cmd) {
  case "build": build(); break;
  case "bump": bump(arg ?? ""); break;
  case "status": await status(); break;
  case "publish": await publish(process.argv.includes("--staged")); break;
  default: fail("usage: bun scripts/release.ts <build|bump patch|minor|major|status|publish [--staged]>");
}
