#!/usr/bin/env node
// Policy check for the factory's pull requests. Reads .agents/policy.json from
// the base branch (never from the pull request), lists the paths the pull
// request changes against its merge base, and decides whether the pull request
// may be merged without a person.
//
// Usage: node .github/factory/policy-check.mjs --kind <bump-deps|triage-fix|planned-task> --base <ref> --head <ref>
// Writes `policy_ok`, `auto_merge`, and `reason` to $GITHUB_OUTPUT (or stdout).
// Exit code 1 when the policy is invalid or a changed path is forbidden.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";

const KINDS = ["bump-deps", "triage-fix", "planned-task"];
const FIELDS = ["bump_deps_forbidden", "triage_forbidden", "auto_merge"];
const AUTO_KINDS = ["triage-fix", "bump-deps", "planned-task"];
// Never auto-merged, whatever the policy says: anything that runs in CI or
// configures the factory, and all game code.
const HARD_NO_AUTO_MERGE = [".github/", ".agents/", "docs/agents/"];

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 << 20 });
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) out[argv[i].replace(/^--/, "")] = argv[i + 1];
  return out;
}

function isPattern(s) {
  return typeof s === "string" && s.length > 0 && s.length <= 200 && !s.startsWith("/") && !s.includes("..");
}

export function validatePolicy(p) {
  if (p === null || typeof p !== "object" || Array.isArray(p)) throw new Error("policy is not an object");
  for (const k of Object.keys(p)) if (!FIELDS.includes(k)) throw new Error(`unknown field ${k}`);
  for (const k of ["bump_deps_forbidden", "triage_forbidden"]) {
    if (p[k] !== undefined && (!Array.isArray(p[k]) || !p[k].every(isPattern))) throw new Error(`${k} must be a list of paths`);
  }
  if (p.auto_merge !== undefined) {
    const a = p.auto_merge;
    if (a === null || typeof a !== "object" || Array.isArray(a)) throw new Error("auto_merge must be an object");
    for (const k of Object.keys(a)) if (!AUTO_KINDS.includes(k)) throw new Error(`unknown auto_merge kind ${k}`);
    for (const k of AUTO_KINDS) {
      if (a[k] !== undefined && (!Array.isArray(a[k]) || !a[k].every(isPattern))) throw new Error(`auto_merge.${k} must be a list of paths`);
    }
  }
  return p;
}

function globToRegExp(pattern) {
  let re = "";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "*") {
      if (pattern[i + 1] === "*") {
        if (pattern[i + 2] === "/") { re += "(?:.*/)?"; i += 2; } else { re += ".*"; i += 1; }
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`, "i");
}

// A forbidden entry matches the path itself or anything under a directory it names.
export function isForbidden(path, entries) {
  const p = path.toLowerCase();
  return entries.some((e) => {
    const el = e.toLowerCase();
    if (/[*?]/.test(e)) return globToRegExp(e).test(path) || globToRegExp(e.endsWith("/") ? `${e}**` : `${e}/**`).test(path);
    if (el.endsWith("/")) return p.startsWith(el);
    return p === el || p.startsWith(`${el}/`);
  });
}

// An auto-merge entry allows only what it names: a directory only with a trailing `/`.
export function isAllowed(path, entries) {
  const p = path.toLowerCase();
  return entries.some((e) => {
    const el = e.toLowerCase();
    if (/[*?]/.test(e)) return globToRegExp(e).test(path);
    if (el.endsWith("/")) return p.startsWith(el);
    return p === el;
  });
}

function readPolicy(base) {
  let text;
  try {
    text = git("show", `${base}:.agents/policy.json`);
  } catch {
    return { missing: true, policy: {} };
  }
  const entry = git("ls-tree", base, "--", ".agents/policy.json").trim();
  const mode = entry.split(/\s+/)[0];
  if (mode !== "100644" && mode !== "100755") throw new Error(".agents/policy.json is not a regular file");
  {

  }
  if (Buffer.byteLength(text) > 16 * 1024) throw new Error("policy larger than 16 KB");
  return { missing: false, policy: validatePolicy(JSON.parse(text)) };
}

// Changed paths with modes, so renames count both sides and symlinks are seen.
export function changedPaths(base, head) {
  const mergeBase = git("merge-base", base, head).trim();
  const raw = git("diff", "--raw", "--no-renames", "-z", mergeBase, head);
  const parts = raw.split("\0").filter(Boolean);
  const out = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const meta = parts[i].split(" ");
    out.push({ path: parts[i + 1], symlink: meta[0].slice(1) === "120000" || meta[1] === "120000" });
  }
  return out;
}

export function decide(kind, policy, changes) {
  const forbiddenList = kind === "bump-deps"
    ? [...(policy.bump_deps_forbidden ?? []), ...(policy.triage_forbidden ?? [])]
    : [...(policy.triage_forbidden ?? [])];
  const forbidden = changes.filter((c) => isForbidden(c.path, forbiddenList)).map((c) => c.path);
  const allow = policy.auto_merge?.[kind] ?? [];
  const notAllowed = changes.filter(
    (c) => c.symlink || !isAllowed(c.path, allow) || isForbidden(c.path, HARD_NO_AUTO_MERGE),
  ).map((c) => c.path);
  return {
    policy_ok: forbidden.length === 0,
    auto_merge: forbidden.length === 0 && changes.length > 0 && notAllowed.length === 0,
    reason: forbidden.length
      ? `forbidden paths changed: ${forbidden.join(", ")}`
      : changes.length === 0
        ? "no changes"
        : notAllowed.length
          ? `not in auto_merge.${kind}: ${notAllowed.join(", ")}`
          : `every changed path is in auto_merge.${kind}`,
  };
}

function output(result) {
  const lines = Object.entries(result).map(([k, v]) => `${k}=${v}`).join("\n") + "\n";
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, lines);
  process.stdout.write(lines);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { kind, base, head } = parseArgs(process.argv.slice(2));
  if (!KINDS.includes(kind) || !base || !head) {
    console.error("usage: policy-check.mjs --kind <bump-deps|triage-fix|planned-task> --base <ref> --head <ref>");
    process.exit(2);
  }
  let result;
  try {
    const { policy } = readPolicy(base);
    result = decide(kind, policy, changedPaths(base, head));
  } catch (e) {
    result = { policy_ok: false, auto_merge: false, reason: `policy-invalid: ${e.message}` };
  }
  output(result);
  process.exit(result.policy_ok ? 0 : 1);
}
