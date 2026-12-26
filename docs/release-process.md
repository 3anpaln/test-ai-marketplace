# Marketplace release process

This runbook covers plugins distributed from this Git repository to Claude Code and Codex. Each plugin has its own version. Users who track the default branch can receive new versions when they refresh their marketplace and installed plugin.

## Version each plugin independently

| Bump | Example | When to use it |
| --- | --- | --- |
| Patch | `1.0.0 → 1.0.1` | A backward-compatible fix |
| Minor | `1.0.0 → 1.1.0` | A backward-compatible capability |
| Major | `1.0.0 → 2.0.0` | A breaking change to invocation, configuration, or behavior users rely on |

For a shared plugin, set the same `version` in `plugins/<name>/.claude-plugin/plugin.json` and `plugins/<name>/plugin.json`. The repository validator requires a version. Keep it in the manifests. A version bump alone needs no catalog edit. Update the relevant catalog when adding, removing, or changing how a plugin is listed or sourced. Claude Code can keep using a cached copy if the computed version stays the same. [Claude Code versioning](https://code.claude.com/docs/en/plugins/host-marketplace#release-a-new-version)

## 1. Prepare the release PR

- Bump the version of each package whose shipped contents change. Update its `CHANGELOG.md` if it has one. Otherwise record the change in the PR or release notes. Include the old and new versions, compatibility changes, and any new permissions or dependencies.
- If a release needs a new dependency version, publish and verify that dependency before publishing its consumer. For version-constrained Claude dependencies, make sure the release tag is available and the installed version satisfies the consumer's range. [Claude Code dependency releases](https://code.claude.com/docs/en/plugins/dependencies#release-a-plugin-that-others-depend-on)
- Run `./scripts/validate-marketplace.ps1` and `claude plugin validate .` from the repository root. For each changed Claude package run `claude plugin validate "./plugins/<name>" --strict`, replacing `<name>` with its ID. Run existing evaluations and add or update a scenario for changed behavior where the plugin has an eval suite. Require the GitHub validation check and maintainer review before merging.

### Prepare the version bump

Use the same PowerShell helper for a patch, minor, major, or explicit higher `MAJOR.MINOR.PATCH` version. It previews by default. With `-Apply`, it updates the version in each manifest and runs the marketplace validator. It reports the suggested tag for the verified release commit. Record the change in the changelog or PR and run the client checks before publishing.

```powershell
./scripts/prepare-plugin-release.ps1 review-tools -Version minor
./scripts/prepare-plugin-release.ps1 review-tools -Version minor -Apply
```

## 2. Test the Git candidate

Use a clean client profile or disposable environment. Replace `candidate-ref` with a branch or tag containing the proposed release. The commands below use the sample plugin ID.

```text
claude plugin marketplace add "3anpaln/ai-marketplace#candidate-ref"
claude plugin install review-tools@ai-marketplace
claude plugin list
codex plugin marketplace add 3anpaln/ai-marketplace --ref candidate-ref
codex plugin add review-tools@ai-marketplace
codex plugin list
```

In each supported client, verify the installed version, then start a fresh session and invoke a changed skill with a known input. In Codex, start a fresh task and ask it to use the skill by name. For Review Tools, use a small synthetic diff with a known regression and check that the review identifies it.

For an update, start with the previous version installed from a test branch, advance that branch to the candidate, refresh the catalog and plugin, and verify the new version and behavior. A pinned release tag is useful for a clean install and stays fixed during an update test.

Record the tested commit, client versions, and results on the PR. Record any skipped client or platform check with the reason and maintainer approval.

## 3. Publish and verify

1. Merge the reviewed PR to `main` and confirm validation passes on the merged commit.
2. Verify that the changed plugin installs from the released Git source in every supported client. Record the full commit SHA and each released plugin version in the PR or release notes. The version describes the change, while the commit identifies the source revision that shipped.
3. When tagging a plugin release, use `<plugin-name>--v<version>`, for example `review-tools--v0.1.1`. An immutable tag is required for Claude Code's version-constrained Git dependencies to resolve to that specific release. Tag the verified commit and keep the tag on that commit. Publish a new version and tag for corrections. [Claude Code release tags](https://code.claude.com/docs/en/plugins/dependencies#create-a-release-tag)

## Refresh the catalog and verify the installed plugin

A catalog refresh updates the client's view of the Git marketplace. Verify the installed copy separately before testing the skill.

Claude Code

```text
claude plugin marketplace update ai-marketplace
claude plugin update review-tools@ai-marketplace
claude plugin list
```

Codex

```text
codex plugin marketplace upgrade ai-marketplace
codex plugin list --marketplace ai-marketplace --json
```

Check the Codex `installed` entries for the expected version. If the catalog refresh leaves the old installed copy in place, install the refreshed entry with `codex plugin add review-tools@ai-marketplace` and check again. Start a new session or task in each client and exercise the changed skill. [Claude Code update instructions](https://code.claude.com/docs/en/plugins/host-marketplace#keep-users-up-to-date) · [Codex CLI reference](https://learn.chatgpt.com/docs/cli/reference#codex-plugin-marketplace)

## Roll back or respond to an incident

### Restore an exact release on the stable channel

The `stable` branch serves the complete marketplace snapshot from an immutable SDD Engineering release tag. The default branch and GitHub Pages track ongoing marketplace publication. Choose a verified tag whose whole catalog and dependency set are suitable for stable users.

Publish the dependency tags and the SDD Engineering tag after verification. Preview the change, then apply it after reviewing the tagged snapshot and the smoke results.

```powershell
./scripts/set-stable-release.ps1 -Version 1.0.0
./scripts/set-stable-release.ps1 -Version 1.0.0 -Apply
```

For the rehearsal, start at `1.0.0`, repeat with `1.1.0` to promote it, then repeat with `1.0.0` to roll back. The command appends a commit with the selected release's exact Git tree to an existing stable branch. A normal Git push advances the branch without moving either release tag. Use `-Remote` to target a disposable rehearsal remote. Fetch and compare the stable tree with the release tag after each transition.

After a public stable transition, dispatch **Marketplace catalog** from `main`. The SDD Engineering detail page labels the published version from `main` and the stable version from the fetched snapshot. The stable badge links to the manifest at the captured commit.

From a separate Git project with an isolated `CLAUDE_CONFIG_DIR`, register `3anpaln/ai-marketplace#stable` once and install into project scope.

```text
claude plugin marketplace add "3anpaln/ai-marketplace#stable"
claude plugin install sdd-engineering@ai-marketplace --scope project
claude plugin list --json
```

After promotion or rollback, run `claude plugin marketplace update ai-marketplace`, then `claude plugin update sdd-engineering@ai-marketplace --scope project`. Compare `claude plugin list --json` with the target version. If the installed version is stale, uninstall the project-scoped plugin, install it again from the refreshed marketplace, and verify the cached files against the tag. Claude Code may append a Git revision suffix to the version ID for a branch snapshot. Record the CLI version ID, cached manifest version, and source revision. Start a new session and run the [clean-client smoke test](../plugins/sdd-engineering/evals/README.md#clean-client-smoke-test) from the consuming project.

For Codex, register the same ref in a clean profile and install the dependencies explicitly.

```text
codex plugin marketplace add 3anpaln/ai-marketplace --ref stable
codex plugin add engineering-paved-path@ai-marketplace
codex plugin add research-tools@ai-marketplace
codex plugin add architecture-review@ai-marketplace
codex plugin add sdd-engineering@ai-marketplace
codex plugin list --marketplace ai-marketplace --json
```

Copy the six [Codex project agents](../plugins/sdd-engineering/README.md#codex) before opening the smoke session. For each promotion or rollback, run `codex plugin marketplace upgrade ai-marketplace --json` and confirm the target version and enabled dependencies in the plugin list. Codex CLI 0.180.0 refreshed the installed package in both directions during rehearsal. Reapply `codex plugin add sdd-engineering@ai-marketplace` if an older client leaves the prior package installed. Refresh any changed project agents from the matching snapshot. In a new session, verify that Run Plan is available and run the approved workflow again.

### Restore behavior for users tracking the default branch

The catalogs in this repository point to bundled packages, so each entry resolves against the marketplace revision the client has checked out. To roll back for users tracking `main`, restore the last good package content through a reviewed PR and publish it with a fresh version in the applicable manifests. Verify that both clients can update from the faulty release. Use a separate test profile with a fixed marketplace tag or commit to reproduce an older package.

On a rollback branch based on the affected release, pass a known-good commit or tag to the same helper. It requires a clean target plugin directory and the same set of client manifests at both revisions. By default it gives the restored package the next patch version after the current one. Review the package diff before preparing the rollback PR. If a rollback also requires catalog or compatibility changes, handle those in the PR.

```powershell
./scripts/prepare-plugin-release.ps1 review-tools -RollbackRef review-tools--v0.1.0
./scripts/prepare-plugin-release.ps1 review-tools -RollbackRef review-tools--v0.1.0 -Apply
```

Replace the example tag with one that exists in your checkout. The helper prepares the working-tree changes. Commit them through the normal PR process and apply the release tag after merge and verification.

If a plugin may be compromised, ask users to disable it, investigate potential data exposure, and coordinate credential rotation where applicable. Record the affected versions and the fixed release. A removed catalog entry can leave installed copies on users' machines.

## Rename or retire a plugin

Keep the published ID stable. To change a label, use Claude Code's `displayName` or Codex's `extensions.com.openai.interface.displayName`. If the ID must change or the plugin is retired, document the migration in the release notes. Claude Code supports a top-level `renames` map in its catalog. Map the old ID to the new ID, or to `null` for retirement, and validate the catalog. For Codex, list explicit steps to install the new ID and remove the old one, or to remove a retired plugin. Test any plugin configuration users need to carry over. [Claude Code rename and removal](https://code.claude.com/docs/en/plugins/host-marketplace#rename-or-remove-a-plugin) · [Codex CLI reference](https://learn.chatgpt.com/docs/cli/reference#codex-plugin)
