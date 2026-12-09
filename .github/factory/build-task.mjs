#!/usr/bin/env node
// Picks the next task for the build agent.
//
// - `implement: run` labeled: the issue itself is the one task.
// - `plan: approved` labeled, or a build pull request merged: read the latest
//   plan board comment (marker <!-- factory-plan:v1 -->), see which tasks
//   already have a merged pull request (marker <!-- factory-build: issue=#N task=ID -->),
//   and pick the first open task whose dependencies are merged.
//
// Usage: node .github/factory/build-task.mjs --issue <n> --mode <implement|plan>
// Writes to $GITHUB_OUTPUT: proceed, task_id, branch, reason, task (multiline).
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const repo = process.env.GITHUB_REPOSITORY;
const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, "")] = process.argv[i + 1];
const issue = Number(args.issue);
const mode = args.mode;

function gh(...a) {
  return execFileSync("gh", a, { encoding: "utf8", maxBuffer: 64 << 20 });
}

function out(o) {
  let s = "";
  const delim = `FACTORY_EOF_${randomUUID()}`;
  for (const [k, v] of Object.entries(o)) {
    if (typeof v === "string" && v.includes("\n")) s += `${k}<<${delim}\n${v}\n${delim}\n`;
    else s += `${k}=${v}\n`;
  }
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, s);
  process.stdout.write(s);
}

function done(o) {
  out({ proceed: "false", task_id: "", branch: "", task: "", ...o });
  process.exit(0);
}

if (!Number.isInteger(issue) || issue <= 0) done({ reason: "no issue number" });

const iss = JSON.parse(gh("issue", "view", String(issue), "-R", repo, "--json", "labels,state,title"));
const labels = iss.labels.map((l) => l.name);
if (iss.state !== "OPEN") done({ reason: "issue is closed" });

if (mode === "implement" || (labels.includes("implement: run") && !labels.includes("plan: approved"))) {
  if (!labels.includes("implement: run")) done({ reason: "implement: run label is not on the issue" });
  out({
    proceed: "true",
    task_id: "implement",
    branch: `factory/build-${issue}-implement`,
    reason: "implement: run",
    task: `Build issue #${issue} as it stands (label implement: run). The task is the issue's title and body.`,
  });
  process.exit(0);
}

if (!labels.includes("plan: approved")) done({ reason: "plan: approved label is not on the issue" });

const comments = JSON.parse(gh("api", "--paginate", `repos/${repo}/issues/${issue}/comments`, "--jq", "[.[] | {body, user: .user.login}]"));
const boards = comments.filter((c) => c.user === "claude[bot]" || c.user === "github-actions[bot]" || c.user === "claude" || c.user === repo.split("/")[0])
  .filter((c) => (c.body ?? "").includes("<!-- factory-plan:v1 -->"));
if (boards.length === 0) done({ reason: "no plan board comment found" });
const boardText = boards[boards.length - 1].body;
const jsonMatch = boardText.slice(boardText.indexOf("<!-- factory-plan:v1 -->")).match(/```json\s*([\s\S]*?)```/);
let board;
try {
  board = JSON.parse(jsonMatch[1]);
} catch {
  done({ reason: "the plan board's json block could not be parsed" });
}
const tasks = Array.isArray(board.tasks) ? board.tasks : [];

const prs = JSON.parse(gh("pr", "list", "-R", repo, "--state", "all", "--limit", "200", "--json", "number,body,state,headRefName,headRepositoryOwner"));
const marker = new RegExp(`<!-- factory-build: issue=#${issue} task=([A-Za-z0-9_-]+) -->`, "g");
const merged = new Set();
const open = new Set();
for (const pr of prs) {
  if (pr.isCrossRepository || (pr.headRefName ?? "").startsWith("factory/") === false) continue;
  for (const m of (pr.body ?? "").matchAll(marker)) {
    if (m[1] === "implement") continue;
    if (pr.state === "MERGED") merged.add(m[1]);
    else if (pr.state === "OPEN") open.add(m[1]);
  }
}

const ids = new Set(tasks.map((t) => String(t.id)));
for (const t of tasks) {
  const id = String(t.id);
  if (merged.has(id) || open.has(id)) continue;
  const deps = (t.depends_on ?? []).map(String);
  if (deps.some((d) => !ids.has(d))) done({ reason: `task ${id} depends on an unknown task` });
  if (deps.every((d) => merged.has(d))) {
    out({
      proceed: "true",
      task_id: id,
      branch: `factory/build-${issue}-${id.toLowerCase()}`,
      reason: "next task",
      task: [
        `Plan summary: ${board.summary ?? ""}`,
        `Task ${id}: ${t.title ?? ""}`,
        `Brief: ${t.brief ?? ""}`,
        `File area (only these may change): ${(t.files ?? []).join(", ")}`,
        `Depends on: ${deps.join(", ") || "none"}`,
        `Done when:\n${(t.done ?? []).map((d) => `- ${d}`).join("\n")}`,
      ].join("\n"),
    });
    process.exit(0);
  }
}
const remaining = tasks.filter((t) => !merged.has(String(t.id))).map((t) => String(t.id));
done({ reason: remaining.length ? `no task is ready; open or waiting: ${remaining.join(", ")}` : "every task is merged" });
