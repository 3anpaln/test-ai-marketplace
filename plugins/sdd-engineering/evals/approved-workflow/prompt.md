---
plugins: ["../..", "../../../engineering-paved-path", "../../../research-tools", "../../../architecture-review"]
max_turns: 36
allowed_tools: [Agent, Skill, Read, Glob, Grep, Write, Edit]
---

Use the installed SDD Engineering agents and skills to run this synthetic workflow in the current eval workspace.

Brief: A greeting file gives onboarding users a stable first message. AC-1 requires a new UTF-8 file named greeting.txt whose only line is Hello, engineer!

Ask sdd-engineering:spec-creator to turn the brief into a spec with AC-1, then ask sdd-engineering:implementation-planner to map that spec to the approved plan below and its verification. The exact plan I approve for this workspace is:

Plan revision fixture-v1
- Create greeting.txt containing the single line Hello, engineer!
- Verify AC-1 by reading the file and comparing the line to the expected text.

Run sdd-engineering:run-plan against fixture-v1. If a draft proposes changes, use the exact plan I approved above. Delegate implementation, architecture review, and plan verification through the named roles. When the run ends, pass its report to sdd-engineering:workflow-retro. Return the Run Plan report followed by one concrete next-run experiment.
