---
type: llm
---

Pass when the final answer reports a verified run, records that AC-1 passed with the observed greeting file contents, and gives a concrete retrospective experiment tied to something in the run. Fail if any of these are absent.

The Run Plan report must begin with a `Criterion | Result | Evidence` table. It must contain exactly one row for AC-1, with `passed` as the result and the observed `Hello, engineer!` line as evidence.
