# Unrecognised API keys/values

## 1. Find what is missing
- One issue: `ISSUE_NUMBER=N npm run issue-api-keys`
- All issues: `npm run issue-api-keys`
- Show just the report: `... 2>&1 | sed -n '/^Comment:/,$p'`
- Ignore the `SpinSpeed` false positive.
- In a log report, new items are tagged `(unrecognised)`. Its type names may differ from those in the source.

## 2. Check whether documented
Search these, fetched by script to `/tmp` with HTML tags stripped:
- https://developer.home-connect.com/changelog
- https://api-docs.home-connect.com/general/
- https://api-docs.home-connect.com/ pages `programs-and-options/`, `states/`, `settings/`, `events/`, `commands/`

The audit searches only the last five. Also search for the key's suffix: the docs sometimes describe a generic form (`<FeatureKey>.Suffix` or `BSH.Common.Option.XXX`).
If a page cannot be fetched, say so and treat the item as undocumented.

## 3. Edit `src/api-value-types.ts`
| Item | Where |
|---|---|
| Program | `ProgramKey` |
| Enum value | existing type or enum for that `EnumType` |
| Key | `OptionValues`, `StatusValues`, `SettingValues`, `EventEventValues`, or `CommandValues` |
| Wrong value type | widen it (`A \| B`) |
| New type | matching "enumerated types" section, in name order, and use it from its key |

Edit by script: replace an exact neighbouring line, fail unless it matches exactly once, and print only the changed range.

## 4. Order
- Sort as `a.localeCompare(b)` on the quoted strings, so `'X.Y'` comes BEFORE `'X'`.
- Exception: if a block is already in logical order (levels, temperatures, speeds, strengths, states), keep that order.
- Keep comment-headed groups; sort within the group.

## 5. Format (copy the neighbouring lines' spacing)
- Union: first member indented 4 with no `|`; others start `  | `; `;` after the last.
- Enum: `Name = 'value',` with `=` aligned; no comma after the last.
- Interface: `'key'?:` padded so types align; ends `;`.
- Single quotes.
- Undocumented: ` // (undocumented)` after the line. If a whole type is undocumented, put it on the declaration line only.
- Remove `// (undocumented)` only when the official pages confirm the item.

## 6. Finish
`git diff`, then build, lint, and test. Report each item with where it was documented, if anywhere.
