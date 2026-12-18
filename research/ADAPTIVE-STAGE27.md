# Stage 27 — Adaptive Strategy Engine V2 (experimental)

Base: exact stage26 ZIP. Package version unchanged (0.7.0-beta.3). No Codex, remote writes, releases, new dependencies, tools or production routing changes.

## Hypothesis
The prior selector first read direct, then paid to obtain a receipt on a repeat. It also ignored whether the client still held a receipt. Test a fixed causal variant: reuse a retained receipt; prime when a request covers at least 24 lines or the same recently verified body was at least 512 UTF-8 bytes; consider virtual context for long paths and different scopes when a compatible catalog exists or three recent distinct scopes have been observed. Otherwise read direct. History is bounded, no lookahead, no pre-reading the source, no learning, no policy promotion. Prior body length is a byte proxy even in token mode; it is not a tokenizer. Logical policy instructions are charged on first use and after context loss. Corruption recovery and stale catalog retries use existing mechanisms. The stage26 four-strategy byte report remained byte-for-byte identical.

## Evaluation
39 synthetic task traces (15 stage26 and 24 new traces across three seeded groups), five strategies, 195 runs, 2,750 verified query steps. New templates: one large read, tiny range with wide lines, unique large requests, late repeat, alternating catalog paths, cache churn beyond eight receipts, overlapping ranges, abrupt pattern switches. Trace definitions and policy fixed before the first comparison; no threshold adjustment after seeing results. All reconstructed bodies, paths and hashes matched the independent source oracle. Prefix replay of a shortened task matches the full task for its common prefix. Repeated byte report identical. Synthetic groups share templates; not independent statistical holdouts or evidence of actual model task quality.

| Strategy | Bytes | Calls | Retries | Tasks worse than direct (39) | Worst excess vs direct | Worst regret vs best fixed per task |
|---|---:|---:|---:|---:|---:|---:|
| Direct | 1556905 | 550 | 0 | 0 | 0 | 37611 |
| Receipt | 1297376 | 556 | 6 | 23 | 2361 | 5443 |
| Virtual | 1572720 | 938 | 12 | 23 | 3414 | 36504 |
| Adaptive V1 | 1339268 | 614 | 11 | 22 | 1797 | 9252 |
| Adaptive V2 | 1299515 | 605 | 8 | 22 | 2677 | 3142 |

V2 reduces aggregate cost by 2.97% vs V1 and 16.53% vs direct, but costs 0.16% more than fixed receipts. On old tasks V2 (191866 B) beats receipt (198579 B); on new tasks V2 (1107649 B) loses to receipt (1098797 B), and marginally beats V1 (1111958 B). V2 worst excess increased from 1797 to 2677 B; worst regret vs best fixed choice declined from 9252 to 3142 B. Hindsight comparator is not available to policy and is not a bound on best possible switching policy. Cache churn was worst V2 regression; priming once-only large requests also incurs overhead. No promotion; next investigate bounded admission/eviction without sacrificing exact evidence.

## Scope and reproducibility
`npm run bench:adaptive-strategy` (bytes), `npm run bench:adaptive-strategy -- --tokens` (requires real o200k_base; fails explicitly if absent). Counts serialized logical requests/responses and per-mode/policy instructions, error replies, retries; excludes actual model prompt, reasoning/output, conversation replay, schema/transport, CPU, latency, real task quality. Random IDs have fixed byte length but token counts can vary. New CI evidence step is experimental and not part of release approval matrix; not executed remotely. Detailed JSON supplied as separate artifact, not added to runtime package. No real assistants connected. No actual token savings claims.

## Verification
Node v22.16.0, optional TypeScript 5.8.3 via RTKX_CONTEXT_PARSER. Stage26 295 pass / 58 fail / 11 skipped; stage27 300 pass / 58 fail / 11 skipped; sorted failed test names identical. Five new tests, ten targeted including original simulator tests passed. Python 2 passed. Real token run fails with missing js-tiktoken/ranks/o200k_base; registry DNS lookup still fails. Node24 and SDK MCP unavailable. Release blocked. No remote change. No visual panel validation.
