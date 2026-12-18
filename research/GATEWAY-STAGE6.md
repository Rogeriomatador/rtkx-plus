# RTKX Plus | Stage 6 — Control Center, collaboration and falsification

Base: local stage 5 ZIP derived from aa65d44; no remote changes, no publishing, no Codex. npm version remains 0.7.0-beta.3. No dependency added. Core and four-tool Gateway catalog unchanged. New behavior requires `profiles` in a locally reviewed policy.

## Decisions / questions ledger

| ID | Status | Decision or question | Falsifier / evidence |
|---|---|---|---|
| D6-01 | IMPLEMENTED, TESTED locally | Profile only restricts existing permissions; start with empty scope. | Any successful preparation before operator selection or outside scope is a failure. |
| D6-02 | IMPLEMENTED, TESTED locally | Local selection is separate from exact action approval. | A chat argument, profile, or stale form allowing an `ask` action is a failure. |
| D6-03 | IMPLEMENTED, TESTED locally | Scope changes revoke pending and ready requests; cannot change during upstream execution. | A revoked request reaches upstream, or completed request executes twice. No cancellation guarantee. |
| D6-04 | MEASURED in bytes | Scope-filtered menu may reduce repeated menu traffic; first selection may cost more. | Equivalent results and count every extra menu; do not infer token savings. |
| Q6-01 | OPEN | Should future workflows approve each mutation separately, or approve a reviewed exact multi-step plan with one click? | Compare per-action vs plan: unauthorized step injection, changed arguments, partial failure, expiry and replay; measure total cost. Never broad authority. |
| Q6-02 | OPEN | Can one safe operation use fewer round trips than prepare/run without weakening approval/replay controls? | Benchmark direct vs gateway and exact request binding; keep sensitive actions separate. |
| Q6-03 | BLOCKED | Native ChatGPT selection UI and real MCP connection. | Actual supported client with SDK, authenticated transport and operator tests; local HTML is not a native widget. |

Keep decision history and record rejected hypotheses, not just successes. Labels describe evidence scope, not maturity of entire project. Tests use fake upstream, except local HTTP requests to approval server. Do not treat skipped or blocked integrations as passed.

## Implementation

- Optional strict profiles (1–12 profiles, subsets of max 16 reviewed options). No additional authority or upstream launches on listing. Initial menu exposes descriptions only, and no fixed-read shortcut until scope is selected. Selected menu is filtered. Profile/custom selection uses private loopback operator page, same-origin POST, monotonic revision, rejects stale form. Scope changes revoke all queued/ready requests, not terminal records. Scope cannot change while an action runs. No multi-user isolation, cancellation, or persistent scope. A client cannot select scope by MCP. Existing trusted-operator boundary remains.
- `gateway/demo.cjs --profiles`: harmless opt-in demo; older demo unchanged. `gateway/scope.test.cjs`: seven tests, including seeded 160-step campaign, HTTP form requests, invalid profiles, stale forms, concurrency and revocation. Existing action approvals continue to bind exact arguments.
- `gateway/scope-bench.cjs`: nine synthetic comparisons, 2/8/16 options × 0/1/5 extra menu refreshes, one verified read. Includes tool listing, instructions and serialized requests/results, including extra scoped refresh. Operator form body bytes tracked separately. No real model, transport, approval page traffic or upstream revalidation traffic. No result cache; equal synthetic read result asserted. No inference about fatura.

## Results

| Options | Extra refreshes | Legacy bytes | Scoped bytes | Calls legacy/scoped |
|---:|---:|---:|---:|---:|
| 2 | 0 | 2976 | 3625 | 3/4 |
| 2 | 1 | 3540 | 4082 | 4/5 |
| 2 | 5 | 5796 | 5910 | 8/9 |
| 8 | 0 | 4080 | 4579 | 3/4 |
| 8 | 1 | 5748 | 5036 | 4/5 |
| 8 | 5 | 12420 | 6864 | 8/9 |
| 16 | 0 | 5570 | 5869 | 3/4 |
| 16 | 1 | 8728 | 6326 | 4/5 |
| 16 | 5 | 21360 | 8154 | 8/9 |

With zero extra refreshes all scoped cases cost more bytes. Do not manufacture refreshes. Primary value is a smaller authorized scope, not guaranteed economy. Profile configuration/review time not measured. Legacy session remains available; no change to Core.

## Validation

Node 22.16.0 (project requires >=24), SDK and js-tiktoken absent. Focused gateway suite: 16 pass, 1 skip (real STDIO). Full suite: 112 pass, 58 fail, 1 skip. Unmodified stage 5 rerun: 105 pass, 58 fail, 1 skip; exact failing test names match. This does not validate blocked paths. Python Blender suite: 2 pass. Native ChatGPT, real upstream SDK, full token counts, CPU/RAM, visual layout not tested. No external server or user's PC connected. No change to remote, installed version or release. A separate stage ZIP and patch are delivered.
