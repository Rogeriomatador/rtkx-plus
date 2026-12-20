---
name: rtkx-economia
description: Report how many tokens RTKX Plus saved and where they went. Use when asked “quanto economizei”, “economia do RTKX”, “RTKX savings” or why RTKX used many tokens.
---

# RTKX Plus · Economia

1. Run `rtkx savings` (all history) or `rtkx savings local 7` (last 7 days UTC). Another profile name replaces local. Use `--json` only if you need fields.
2. Report saved tokens and percent, used versus sources, calls, and the top operation with its tokens per call. Say it is a local estimate in o200k_base, not a bill.
3. "no metered calls yet" means the MCP runs without `--memory PROFILE --meter o200k_base`. Say so; change the client configuration only if the user asks.
4. If one operation dominates, name it with one tip: recall → ask only for the rows you will use; project_find → set budgetTokens; studio → narrow fields or max_depth.
5. For the chart, call connect with video true and give the returned dashboard URL. Never publish these numbers; they come from the user's own history.
