# RTKX Codex Efficiency V3 — local integration preview

This is not a published 0.8.0 stable release. The source patch applies to public main c77f2b8 and deliberately leaves package version, release metadata, existing test discovery and CI unchanged so the independent stable-release work can be merged without replacement. The Windows runtime preview is based on the previously installed 0.8.0-beta.8 copy.

## New work

- codex-cost, codex-audit and codex-waste: measure local transcript deltas, text output estimates, category and opportunity ranking without sending transcripts or starting any model.
- codex-budget: warn once per turn on large context/turn usage, large tool responses, and verified exact duplicate read results. The output warning works even when a recent token snapshot is unavailable. Metadata is hashed, isolated per turn, and bounded per turn. No tool result is modified, no approval is granted, no action is blocked.
- RTKX_CODEX_SEARCH_BUDGET: opt-in default cap for project_find result pages; count-only and explicit budgets unchanged.
- RTKX_CODEX_RECALL_BUDGET: opt-in pagination of large default recall ranges. format page returns exact spans, nextStart, requestedEnd. format rows and raw remain exact and unrestricted by the optional page budget. A single oversized row is never silently cut.
- RTKX_CODEX_OVERVIEW_BUDGET: opt-in bounded broad source/structured capture auto overview with original snapshot retained and next offset. Exact named definitions, receipts, explicit limits, diagnostics/logs and mutations remain untouched. Falls back to exact recall page when a large file has no recognized symbols.
- codex-prepare: produces review-only project config.toml, hooks.json, instructions and hashed manifest in a new directory. Does not edit project or global settings; preserves existing config. Normal hook trust applies.
- codex-compare: compare two local sessions with same model and effort and complete counters. Separates cached input, uncached input, output, peak context, rounds and tool counts. Does not assert exclusive shared quota savings or quality equivalence.

## Usage

In this package directory, use the following commands (or rtkx.cmd after an explicit install):

    node rtkx.cjs codex-prepare --out C:\path\new-review-kit --project C:\path\project --studio
    node rtkx.cjs codex-budget --hook-config
    node rtkx.cjs codex-waste --session SESSION_ID
    node rtkx.cjs codex-compare --before BASELINE_SESSION_ID --after CANDIDATE_SESSION_ID

Use balanced mode initially. A review kit sets all three optional source budgets to 1200 tokens, limits concurrent subagents to 1 in the proposed config and retains the existing exact-mode escape hatches. Set any individual budget to 0 or remove it to restore the legacy behavior. No global config was changed; merge intended fields only and trust hooks normally.

## Evidence and limitations

Actual Fatal Kick rollout showed 69 usage intervals and multiple larger operations in capture auto and recall. Synthetic MCP first-page search: 1,351 -> 204 text tokens, exact 40 hits through pagination. Exact recall: 1,440 -> about 285 tokens, full 80 rows reconstructed byte-for-byte. Broad code overview: 828 -> 188 tokens. Compact schema remains within original 340-token test and signed benchmark fixture. These represent local tool-text exposure, not measured account quota reduction. Retrieving every page can cost more than one full read. Prefer precise queries, retrieve more only when necessary, and preserve important error evidence.

Codex CLI 0.173.0 isolated configuration was parsed without inference; MCP stdio tests exercised the actual server in both compact and standard modes. Live Codex hook dispatch and matched real-session quota comparison remain unverified. Hosted tools can fall outside local hooks. Official docs: https://learn.chatgpt.com/docs/hooks and https://learn.chatgpt.com/docs/extend/mcp.

## Integration

Apply the source patch only in a reviewed branch after git apply --check succeeds. If the other local 0.8.0 checkout includes different changes to mcp.cjs or rtkx.cjs, merge those hunks manually, preserving its auto-discovered tests. The preview source patch intentionally does not modify package.json, package-lock.json, the CI matrix or release docs. Ensure the test runner discovers all new *.test.cjs files and package manifest includes the new docs. Verify the combined checkout before publishing. Publication and installation are separate actions.
