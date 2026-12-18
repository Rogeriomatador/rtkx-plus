# Stage 26 — Simulator V2: causal strategy trace replay

Experimental copy of stage 25, package version unchanged (0.7.0-beta.3). No Codex, remote changes, release, new dependencies or production routing changes.

## Hypothesis and method

Can a fixed causal heuristic limit the cost of choosing an unsuitable context strategy? Compare real local Range Batch (without and with retained receipts), Virtual Context and an experimental selector. It sees only prior explicit queries and current requested ranges; no future trace, oracle or measured comparison costs. Start direct, use receipts after a repeated substantial range, consider virtual after three distinct recent scopes on the same long paths. Reset history, retained pages, catalog and charged instructions at explicit context loss. No policy training or promotion. No source content leaves the process.

Three synthetic partitions (discovery, holdout, challenge), each with five task traces: one small read, repeated large range with edit/corruption/loss, distributed distinct reads with edit/loss, mixed, changing scopes. Same 61 steps per partition, 15 traces total, four strategies, 60 runs, 732 independently verified selections. Fixtures include Unicode; challenge shortens paths. Partitions share trace patterns and are NOT statistically independent holdouts. All 732 returned range bodies, paths and hashes matched an independent disk-based oracle. Corrupt receipt and stale catalog retries are charged, including error replies; no oracle calls charged. Client keeps at most eight receipt pages; loss is explicit, no claim that LLM can reconstruct opaque references. Each run uses fresh isolated directory. Byte-mode repeated JSON output matched exactly.

## Results: UTF-8 bytes, NOT tokens

| Strategy | Total | Calls | Recovery retries | Tasks costing more than direct | Worst extra per task |
|---|---:|---:|---:|---:|---:|
| Direct | 337274 | 183 | 0 | 0/15 | 0 |
| Receipt | 198579 | 186 | 3 | 8/15 | 1594 |
| Virtual | 333150 | 285 | 6 | 8/15 | 2238 |
| Adaptive | 227310 | 196 | 5 | 7/15 | 234 |

Receipt wins aggregate (41.1% lower than direct); adaptive lowers aggregate 32.6%, but costs 14.5% more than fixed receipt. Adaptive limits absolute worst observed extra vs direct, but still regresses 7 tasks. Example discovery single: direct 788, receipt 1231, virtual 1020, adaptive 905. Repeated edit: 49636, 19433, 48547, 27035. Distributed: 17390, 18984, 13585, 16621. No universal winner. Keep heuristic in research only. Counts serialized logical requests, responses and per-mode instructions; excludes schema/transport, real user prompt, model reasoning/output, replay of conversation history, real completion quality, CPU/latency. Virtual open/read are local APIs not real MCP exposed tools; exact reconstruction uses deterministic client decoders. Byte numbers are not token savings, actual token mode fails without vocabulary; random receipt/catalog IDs can vary in token counts. No claims of statistical significance or task-solving improvement.

## Reproduction

`npm run bench:simulator-v2` (bytes); `npm run bench:simulator-v2 -- --tokens` (requires real o200k_base, fails explicitly without it). CI separate experimental token evidence step, no remote run. Existing matrix unchanged; this report is not eligible for policy promotion. Five new tests: exact cost ledger and coverage, charged corrupted receipt recovery, stale catalog recovery, causal selection, per-task regressions. Local Node 22.16.0 with optional TypeScript 5.8.3: stage25 290 pass /58 fail /11 skipped; stage26 295 pass /58 fail /11 skipped; identical sorted failing test names. Python 2 pass. SDK/tokenizer missing; Node 24 unavailable; registry DNS not resolved. Release remains blocked. No tests of real assistants or panel. Next: compare richer adversarial traces with variable task lengths and real token counts; investigate cold strategy selection without assuming intent.
