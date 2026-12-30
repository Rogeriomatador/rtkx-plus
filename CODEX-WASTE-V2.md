# RTKX Plus - Codex Efficiency V2 (preview)

Base: tested Windows installed 0.8.0-beta.8 copy; separate integration patch against public main c77f2b8. Does not change release metadata, test discovery, branches, CI, SDK versions or global configuration. Merge into the separately prepared 0.8.0 checkout only after reviewing the diff and running its discovered test suite.

## Run local replay
node rtkx.cjs codex-waste --session <ID> --output-bytes 6000
node rtkx.cjs codex-waste --session <ID> --json
node rtkx.cjs codex-audit --session <ID>
node rtkx.cjs codex-budget --hook-config

The waste report groups observed tool calls and outputs by category and safe name. It ranks text volume multiplied by subsequent nonzero token-usage intervals. This is a proxy for context exposure, not exact retained context, per-tool tokens, money or quota savings. It excludes image payloads and never exports contents, prompts or command arguments. Nested code-mode labels are static hints, not execution evidence. Agent messages are separate from unmatched outputs. Exact repeated reads require the same observed request and output; use a receipt only when the source is known unchanged.

On the Fatal Kick session, 69 usage intervals, 29,745 bytes (8,488 estimated text tokens) from direct exec reads and 28,524 bytes (9,558 estimated text tokens) from RTKX reads; four replies above 6,000 bytes. No exact duplicated read/search outputs observed. These are approximate text tokens, not the actual Codex charges.

## Reduce output at source (MCP, opt-in)
Set RTKX_CODEX_SEARCH_BUDGET=1200 in the environment of the RTKX MCP process, then start the server as usual. This supplies a default budget for project_find pages only, when the caller does not specify its own budget. Count-only and explicit budgets are unchanged. Set 0 or unset to restore legacy behavior. Uses the existing token-aware page fitter, with omittedByBudget and nextOffset. Never silently drops a requested exact code range or changes a write or test result.

In a synthetic 40-hit fixture, standard and compact MCP first-page output fell from 1,351 to 204 o200k_base tokens at a 220-token budget (84.9% smaller first page). All 40 hits were recovered in order across 7 pages; if every page is requested, aggregate overhead may be greater. Use narrow searches and only request additional pages when needed. This does not prove account-quota savings.

## Live advisory (opt-in hook)
The previous codex-budget hook also observes supported PostToolUse responses. It warns once per turn on a text output >=12,000 bytes, and on a repeated exact read result (explicit MCP errors excluded) with a distinct tool-use ID. It never rewrites or drops results, never approves or blocks tools, and stores only per-turn hashed metadata. An absent recent token snapshot or oversized hook input can cause fail-open. Hosted web searches and some other events do not dispatch local hooks. Review the emitted config and trust it via normal Codex UI; no automatic installation.

Docs: https://learn.chatgpt.com/docs/hooks

## Validation
28 targeted tests passed on Windows Node 24.22.1, including two real MCP stdio servers (standard/compact), exact pagination, explicit budget, count-only, privacy, warnings once per turn, repeated callback, reset and malformed records. Actual active Codex hook dispatch and two-session account quota comparison are not yet validated. No model calls were made.
