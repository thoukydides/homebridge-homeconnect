# Draft or review a reply

Draft only. Never post, label, close, or otherwise change anything on GitHub.

## Gather
- `gh issue view N --comments` or `gh pr view N --comments` (`gh pr diff N` for changes).
- Discussions: GitHub MCP, or a `gh api graphql` query (never a mutation).
- Earlier automated triage comments are context: do not repeat them.
- Verify every technical claim against the code (and Dosu `read_knowledge`, if available) before stating it.

## Write
- Professional, precise, British English; adapt the tone to the reporter's.
- Answer first, then evidence, then the next step.
- Avoid unnecessary jargon. State established facts firmly; do not dilute them. Mark real uncertainty plainly.
- Do not promise fixes, releases, or dates.
- Do not perform triage unless asked (routing rules: `.github/prompts/issue-quality-guidance.md`).

## Review mode
List factual errors first, then omissions and tone; then give a revised draft.
