---
name: bump-deps
description: Keep 柴犬軍団's npm dependencies up to date. Use for the weekly dependency bump.
---

# Upgrading dependencies in 柴犬軍団

A small Vite + TypeScript project managed with npm. Dev dependencies only: `vite`, `typescript`, `tsx`. The goal is one pull request that moves them to their newest versions and still passes `npm test` and `npm run build`.

## What to check

1. `npm outdated --json` for npm packages.
2. Majors: read the changelog or release notes first, and take them one at a time.
3. Do not change the Node.js version in `.github/workflows/` and do not re-pin actions. The Claude GitHub App cannot push workflow changes anyway.

## How to upgrade

- Batch patch and minor updates: `npm update`, or `npm install -D <name>@<version>` for each.
- If a major breaks the build or tests, try a small fix. If it cannot be made to pass with reasonable effort, revert just that upgrade and report it as skipped with the reason.
- Keep `package.json` and `package-lock.json` in step (`npm install` rewrites the lockfile).

## Bounds

- The policy is `.agents/policy.json` on `main`. `bump_deps_forbidden` paths may not change.
- Only a pull request whose every changed path is in `auto_merge.bump-deps` (normally `package.json` and `package-lock.json`) can merge without a person, and only when the repository allows auto-merge. A change under `src/` or `test/` always waits for a person.

## Verification

`npm ci`, `npm test` and `npm run build` must pass on the final state.

## Report

List each package: old version, new version, and patch/minor/major. List skipped upgrades with reasons, and the checks you ran with their results.
