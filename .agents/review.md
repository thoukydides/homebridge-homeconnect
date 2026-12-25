# Review code changes

Start with `git diff --stat` (or `gh pr diff N`), then read the diff file by file with enough surrounding code.
If Dosu is available, `read_knowledge` for relevant prior decisions.

## Check
- Correctness, including appliance disconnected, missing scope, and unsupported feature paths.
- Rate limits: no new unbounded polling or per-event API calls.
- `getCached` keys stable and unique; unhandled promises use `detached`.
- HomeKit errors go through `onSet*` / `onGet` helpers.
- Existing users: changing a service type or subtype, or an optional feature name, can break automations or configuration. Changed defaults must be called out.
- New config fields: `config-types.ts`, `homebridge-ui/schema.ts`.
- Browser code in `homebridge-ui/public/` imports no Node.js modules.
- No hand edits to `src/ti/`, no version bump.

## Report
Findings by severity, each with `file:line`, the failure it causes, and a fix.
Omit style points that lint enforces. Say if there are no findings.
Run build and lint (and test last) if the changes are checked out.
