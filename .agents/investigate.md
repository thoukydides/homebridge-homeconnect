# Investigate a bug or requested change

1. Get the facts: `gh issue view N --comments`. Note plugin version, appliance type, model, and log errors.
2. If Dosu is available, `read_knowledge` once for prior decisions and known problems.
3. Check it is not already fixed: search `CHANGELOG.md` and `git log --oneline -20`.
4. Trace the code: `platform.ts` (type → class), then `appliance-*.ts` (mixins and keys), then `has-*.ts`, then `homeconnect-device.ts` / `api*.ts`.
5. Distinguish a plugin bug from a Home Connect API or appliance limitation. The plugin can only do what the API offers.
6. To reproduce without hardware, `src/mock/` provides some appliance types (config `"debug": ["Mock Appliances"]`).

Do not change code unless asked.

## Report
- Cause, with `file:line` evidence
- Confidence, and what is unverified
- Proposed fix, smallest first, with effect on existing users
- What to ask the reporter, only if it would change the answer

Record a finding with Dosu `write_knowledge` only if it is verified, durable, and not obvious from the code.
