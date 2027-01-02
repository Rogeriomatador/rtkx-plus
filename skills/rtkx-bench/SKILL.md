---
name: rtkx-bench
description: Use for RTKX Plus token audits, compression regressions and reproducible before/after benchmarks. Use only when measuring or improving RTKX.
---

# RTKX Plus measurements

1. Identify the target checkout. Prefer `node rtkx.cjs --version` and `node rtkx.cjs --help` there. An installed `rtkx` may be older. Check the target command exists.
2. Run `node rtkx.cjs token-bench` for fixed synthetic cases. In a checkout, compare with `docs/data/adaptive07.json`. For CPU timings run `npm run bench:counter` separately. Keep raw stdout and stderr for failures and tests.
3. Compare identical answers. Expand packets, compare original bytes where promised, verify ordered hits, page coverage, omitted counts and missing versus null. Include a short or irregular control. Reject measurements with drift.
4. Report encoding, baseline, requests, replies and calls when available. Calculate signed savings as baseline minus candidate. Separate reply-only, discovery, instructions, full exchanges and elapsed time. Never add overlapping counters. For a session with metering, use connect with usage true. Its source baseline counts each capture, including repeats.
5. For changes run `npm test` and `python -m unittest discover -s blender`. Publish only reviewed synthetic results with user authorization. Never invoke --submit automatically or expose source, paths, prompts or profiles.

Use paired cold and warm runs. Compare complete tasks at equal correctness. Include discovery and retries. Report losses and median separately.
