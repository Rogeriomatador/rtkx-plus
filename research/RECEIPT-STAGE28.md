# Stage 28 — Intelligent Cache Manager (experimental)

Base: exact stage27 archive; package version unchanged. No Codex, remote operations, releases, dependencies or default routing changes.

## Hypotheses and implementation
The existing Range Batch server retains eight receipt IDs in issuance order; even a renewed receipt for the same scope consumes another entry, whereas the simulated client retains one page per query. Compare three policies with the same maximum of eight entries at each endpoint: existing FIFO, scope FIFO (replace prior entry for the same scope), protected (scope replacement plus promotion on a repeated scope, maximum four protected entries, demote oldest protected on overflow, evict oldest unprotected first). Both new policies are explicit research-only constructor options; MCP callers still use the existing default. Successful issuance changes metadata only; source reading and hash verification, request budget, delta selection and decoder remain unchanged. Old superseded IDs may miss and receive full results. A client must explicitly hold a valid page to request reuse; server entries do not establish client retention or authorization. No persistent data, no extra MCP fields or tools. The extra maps and policy bookkeeping have not been profiled; eight entries is not a guarantee of equal heap or actual retained client context size. The existing per-receipt fingerprint cap remains 8192 lines. No size-weighted or learned admission policy is implemented yet.

## Experiment
51 tasks (39 previous and 12 new synthetic traces across two seeded groups), six strategies, 306 task runs, 5652 exact-source query checks. New workloads: hot scopes interrupted by scan, unseen nine-scope cycle, phase switches, mixed scan and context loss, one-time requests, nine hot scopes. Fixed policy before first benchmark; no tuning after results. The prior benchmark output is compared separately. Each decoded response is verified against independent source oracle. Corruption and loss are explicitly included; logical instruction, request, response, retry costs charged. Not real model or transport costs; no real task-quality evidence. Synthetic templates are not independent statistical holdouts.

| Strategy | Bytes | Calls | Retries | Tasks worse than FIFO receipts | Tasks worse than direct |
|---|---:|---:|---:|---:|---:|
| Direct | 2609337 | 942 | 0 | 24 | 0 |
| FIFO receipts | 2140821 | 950 | 8 | 0 | 27 |
| Scope FIFO receipts | 2116661 | 950 | 8 | 0 | 27 |
| Protected receipts | 2071801 | 950 | 8 | 0 | 27 |
| Adaptive V2 FIFO | 2145172 | 999 | 10 | 39 | 26 |
| Adaptive V2 protected | 2076152 | 999 | 10 | 31 | 26 |

Protected fixed receipts reduce aggregate bytes 3.22% against fixed FIFO, 20.60% against direct. Scope FIFO alone reduces 1.13% against FIFO. Adaptive V2 protected reduces 3.22% against its FIFO variant but remains 4351 bytes more expensive than fixed protected receipts. Protected fixed policy has zero task regressions against FIFO on these traces, but 27 tasks remain worse than direct (worst excess 2508 bytes); no claim of universal dominance. All observed gains come from new cache stress templates, with no gains on the 39 previous tasks. No automatic promotion. Unseen cycles and once-only requests remain limitations. Both policies can evict useful entries and may regress on other workloads. The client model is cooperative and uses the same retention policy as the server; other clients may have different retention and experience more misses.

## Verification
`npm run bench:receipt-retention` or `npm run bench:receipt-retention -- --tokens` (fails explicitly if tokenizer absent). Repeated bytes report identical. Node22.16.0 with optional TypeScript 5.8.3: 305 pass / 58 fail / 11 skipped, versus 300 / 58 / 11 in stage27; sorted failed test names unchanged. Five new tests passed; Python two passed. Token run failed due to missing js-tiktoken/ranks/o200k_base; Node24/SDK unavailable, npm registry DNS unresolved. No real assistant connection, RAM/CPU profiling or visual dashboard validation. Release remains blocked.
