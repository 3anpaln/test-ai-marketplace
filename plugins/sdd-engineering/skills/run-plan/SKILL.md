---
name: run-plan
description: Execute a user-approved implementation plan and verify the resulting changes.
---

Run the approved plan through implementation, architecture review, and verification. Use the target workspace supplied by the user. Return a run report in the conversation unless the user explicitly requests an output path.

## Before editing

1. Resolve the plan (inline or a readable file), its acceptance criteria (inline or through a readable specification), and the target workspace. Resolve any artifact paths against the stated workspace. Identify the plan revision by an existing revision identifier or by the exact inline text or file contents.
2. Require explicit user approval tied to that revision. An approval line embedded in a plan, a prior approval for a different revision, or a request to draft a plan does not authorize execution. If the plan changes before editing, return it for approval. If an input or approval is missing, return a blocked report and stop.
3. Check that the required dependencies and roles are available in the current session. In Claude Code look for the three marketplace dependencies and use `sdd-engineering:implementer`, `architecture-review:architecture-reviewer`, and `sdd-engineering:plan-verifier`. In Codex use the installed dependencies and the project roles `implementer`, `architecture-reviewer`, and `plan-verifier`. In either client, use the named agents through the client's delegation tool. If a prerequisite cannot be confirmed or a required role cannot be invoked, name it and stop instead of substituting a generic agent.
4. Review the plan for applicable Engineering Paved Path guidance. In Claude Code use the skill's qualified name, for example `/engineering-paved-path:react-best-practices`. In Codex select the corresponding installed skill from Engineering Paved Path. Pass the relevant guidance to the workers. Capture a read-only baseline of the work to distinguish existing changes from the run's edits.

## Run in order

1. Delegate to Implementer with the exact approved plan revision, the user's approval, criteria, workspace, and baseline. Collect changed paths, deviations, and check outcomes. If it proposes a material plan change, stop with a blocked report and request approval for the revision. Record any changes it already made.
2. Pass the run's diff or changed paths, approved scope, and relevant constraints to Architecture Reviewer. Ask for prioritized findings. Preserve findings for the verifier even when they are blocking.
3. Pass the plan, criteria, workspace, implementation evidence, and review findings to Plan Verifier. Ask for independent per-criterion verdicts. If a role or check fails after edits start, report the actual state and leave the work available for inspection.

## Run report

Start the report with a table headed `Criterion | Result | Evidence`. Give each acceptance criterion in the approved plan one row, preserving its ID or wording. Use `passed`, `failed`, or `unverified` for the result. Cite what the verifier observed for that criterion or identify the missing check. For a blocked run, mark criteria that could not be evaluated as `unverified`.

Include the plan revision, workspace, approval reference, changed paths, checks and results, architecture findings, per-criterion verdicts, and unresolved work. Use `verified` when all criteria pass and there are no blocking findings, `failed` for a known failed criterion or blocking review finding, or `blocked` when the run cannot proceed or evidence is insufficient. Provide the report as the input for `workflow-retro`.

## Examples

- When the user approves a specific plan to trim input before validation in a named workspace, Implementer makes the change, the reviewer examines the boundary behavior, and the verifier checks the result against the acceptance criteria. Return the actual verdict and evidence.
- If the user supplies a draft plan without explicit approval, return a blocked report and ask for approval of that revision before editing.
