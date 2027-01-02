---
name: rtkx-economia
description: RTKX Plus savings and token costs. Use for “quanto economizei”, “economia do RTKX” or high usage.
---

# RTKX Plus · Economia

1. Run `rtkx cost` first: the real tokens of the last Claude Code conversation (`--days 7` for a period), with the opening, the cache and each tool. Then `rtkx savings local 7` (last 7 days UTC; without 7, all history).
2. Say both. savings compares RTKX with reading everything whole, so its percent is not a cut in the conversation or in the bill. From cost, tell the share that passed through RTKX and the heaviest part. Never add the two.
3. "no metered calls yet" means the MCP runs without `--memory PROFILE --meter o200k_base`. Say so; change the client configuration only if the user asks.
4. "large native reads outside rtkx" are whole files read without it. If large, say so and check `rtkx hook`.
5. If one part dominates, name it with one tip: opening → turn off in /plugin what this project does not use, or start a new conversation for a new subject; scripts read whole twice → ask for the functions by name; recall → ask only for the rows you will use; project_find → set budgetTokens; studio → narrow fields or max_depth.
6. For the chart, call connect with video true and give the returned dashboard URL. Never publish these numbers; they come from the user's own history.

Separate opening context, cached reads, new input and output. Never extrapolate a recall benchmark to a full session. Report failed retries.
