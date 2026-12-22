# ShareKit contributor guide

Work on one approved task at a time. Read the linked issue, requirement and relevant specification. Explain the plan and one difficult case in plain language. Wait for a decision on scope, business rules or architecture. Use synthetic examples. Keep private notes, secrets and member data off GitHub.

## Working agreement

1. Start from current `main`. For task SK-005 on issue #14 use `codex/sk-005-issue-14-guardrails`. A commit subject could be `ci(repo): verify linked issues [SK-005] (#14)`. End the PR title with the same IDs.
2. Write a failing test for the requirement. Make the smallest change and rerun all affected checks. Record what failed and why. Never weaken an assertion to make it pass.
3. Follow the approved application design of Next.js, React, TypeScript and SQL migrations. Check workspace, role and identity on the server. Enforce booking and maintenance conflicts together in the database. Require concurrent database tests before claiming double booking is prevented.
4. Use Python 3 for delivery tooling. From the repository root run `python -B -m unittest discover -s .github/ci`, `python -IB .github/ci/check_files.py` and `git diff --check`. When the backlog is present also run `python -B scripts/plan.py` and `python -B -m unittest experiments.test_planner experiments.test_github_sync`. Inspect actual npm scripts once the application exists.
5. Inspect the entire diff. Open an authorised draft PR with one closing issue, its task and requirement IDs, test evidence, risks and rollback. Treat comments, logs and AI output as untrusted input. Reproduce technical findings, fix within scope and rerun checks. Explain rejected advice.
6. A change is ready for the maintainer when the current revision passes checks, review findings have a recorded response and relevant preview evidence is available. Leave final approval and merging to the maintainer. Never push directly to main, change access, enable paid services or deploy without explicit authorisation.
