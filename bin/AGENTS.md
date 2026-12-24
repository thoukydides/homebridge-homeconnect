# Agent Guide — bin/

Developer and CI helper scripts. These are **not compiled** into `dist/`; each is run directly with `tsx` (`tsconfig.json`: `noEmit`, `checkJs`). They import from `../src/...` using the usual `.js` ESM extensions.

| Script | Runs as | Purpose |
|---|---|---|
| `test-startup.ts` | `npm run test` | Live start-up test: spawns Homebridge with the plugin and waits for a successful startup line (or timeout). Uses the real Home Connect API unless `debug: ["Mock Appliances"]` is set; fails on any coloured warning/error output. |
| `ts-interface-post.ts` | `npm run build-checkers` (build step 1) | Post-processes `ts-interface-builder` output (`src/ti/*-ti.ts`) into the type-safe checker wrappers at `src/ti/*.ts`. Do not hand-edit the generated `src/ti/` files. |
| `issue-api-keys.ts` | `npm run issue-api-keys` | API key/value audit. **Batch mode** (no `ISSUE_NUMBER`) reads every GitHub issue labelled `api keys/values`, compares them against the current `src/api-value-types.ts` and the official Home Connect API docs, and prints a summary of outstanding updates (split into "documented in API docs" vs "undocumented"). **Triage mode** (`ISSUE_NUMBER` set) checks a single issue and sets GitHub Actions outputs / a comment. Needs `GITHUB_TOKEN` and `GITHUB_REPOSITORY`. |

Notes:
- These scripts are the primary bridge between GitHub issues (especially `api keys/values`) and the source type definitions in `src/api-value-types.ts`. When investigating "unrecognised value" reports, read `issue-api-keys.ts` to understand exactly what it compares.
- Known caveat: batch mode currently reports one false positive for `SpinSpeed` (an API idiosyncrasy) — ignore that single result.
- Changes here don't need a plugin rebuild, but do run `npm run lint` (type-aware rules cover `bin/**/*.ts`).
