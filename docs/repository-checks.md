# How a change reaches main

[Task #14](https://github.com/SanyaBoroda4/sharekit/issues/14) tracks SK-005 and delivery requirement DLV-04. GitHub numbers issues and pull requests in one sequence. [Issue #13](https://github.com/SanyaBoroda4/sharekit/issues/13) describes SK-004. [Draft #61](https://github.com/SanyaBoroda4/sharekit/pull/61) contains the proposed changes for that task.

## Reviewing a change

1. Compare the linked task with the proposed behaviour. Check the failure case in the test plan.
2. Open **Checks**. **ShareKit policy** matches the GitHub closing issue and requirement to the branch, PR and conventional commit subjects. **ShareKit tests** checks file names, templates, the dependency schedule and policy examples. It runs the planner and sync tests when present.
3. Inspect the diff, especially changes to the checks themselves. Resolve review threads after verifying the response. Only the maintainer decides whether to merge.
4. Check the [active rules for main](https://github.com/SanyaBoroda4/sharekit/rules?ref=refs%2Fheads%2Fmain). The intended rules require an up-to-date PR, passing checks from GitHub Actions and resolved conversations. They block direct pushes, force pushes and deletion with no bypass list. The solo maintainer performs the final review manually. GitHub does not require a second person's approval.

## How to connect work to a task

Start the PR description with a single line such as `Closes #23 · SK-014 · REQ-005 · REQ-012`. Use the real issue number, task key and at least one requirement from the task. For a delivery task use the same format, for example `Closes #14 · SK-005 · DLV-04`.

Each declared ID must have its own heading under **Acceptance and context** in the synced part of that issue. References in estimates, notes and other requirements do not assign work. List only the IDs this PR covers. Mention requirements from other tasks only as examples under `## Evidence`. A reviewer checks whether the actual change meets those requirements.

Include at least one nonempty `## Test plan`, `## Tests` or `## Evidence` section. Describe what you tried and what happened. A heading or a template comment alone is insufficient.

## Reproduce the checks

Run from the repository root with Git and Python 3.

```sh
python -B -m unittest discover -s .github/ci -v
python -IB .github/ci/check_files.py
```

The fixtures include a correctly linked example and a wrong issue number. The latter must be rejected. No test posts an issue or attempts a direct push. To inspect live rules with the GitHub CLI, run `gh api repos/SanyaBoroda4/sharekit/rules/branches/main`.

The checks run on draft and ready PRs against main. A PR created before this workflow lands must be updated with the current main to run it. An edit to the PR body reruns validation. Changes to the linked issue alone do not trigger a fresh run.

## Automation boundaries

- Follow `codex/sk-NNN-issue-N-topic` for new work. Older names such as `codex/sk-004-github-sync` still include a stable task ID. The optional numeric issue belongs immediately after the task key and must match. Use the same convention for a corrective PR or revert.
- The commit check uses the two revisions from the same GitHub event and skips merge commits. The live head must still match. An updated main requires a fresh run.
- The tests compare both Dependabot and cubic settings with reviewed copies, including YAML indentation. A change to either file requires inspection, even for formatting. Review the corresponding test changes before accepting a new baseline.
- Dependabot updates use GitHub's bot identity, a Dependabot branch and the `chore(deps)` prefix. They still need tests and review. Weekly Actions version checks begin once the configuration reaches main. Add npm coverage alongside the first package manifest.
- GitHub secret scanning and push protection cover supported patterns. File checks also flag tracked local credentials by name. Use synthetic data and inspect the diff for anything these checks miss.
- `cubic.yaml` describes review preferences. It grants no access. Confirm the app installation and a real review on the current revision separately. Automated approval, automatic fixes and automatic thread resolution are disabled in this configuration.
