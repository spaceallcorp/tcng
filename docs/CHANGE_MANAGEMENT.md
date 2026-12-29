# Change Management & Traceability

This document defines how production changes to this repository are recorded so
the process is auditable against **ISO/IEC 27001:2022** and **ISO 9001:2015**.
It is adapted to this repository: the deploy branch is **`main`**, which is also
the default branch.

For credential changes, this document is subordinate to
[`CREDENTIALS_MIGRATION_PLAYBOOK.md`](./CREDENTIALS_MIGRATION_PLAYBOOK.md): the
playbook defines the technical order (`secrets first, deletion second`, then
rotation). This document defines the surrounding change record and approvals.

## Principles

1. Every production change has a **change request issue** (`CHG:`) or an
   **incident** (`INC:`) that leads to one. Credential exposures use `SEC:`.
2. Code reaches `main` only through a **pull request** with review.
3. CI proves the build; a **post-deploy smoke test** proves the change is live.
4. Evidence (issue, PR, commit, CI run, deploy result, tag) is retained.
5. Changes are reversible: every change documents a **rollback**.
6. Implementer and approver are different people.

## Lifecycle

```
Issue (change_request.yml / incident.yml / security.yml)
      │  approved by a reviewer
      ▼
Branch ──► Pull Request (PULL_REQUEST_TEMPLATE.md, "Closes #<n>")
      │  required status check: build
      ▼
Merge to main ──► deploy job (environment: production, approval required)
      │  deploy evidence comment posted on the linked issue
      │  release tag vYYYY.MM.DD-<shortsha>
      ▼
Issue closed as completed
```

## Identity of records

| Artifact | Purpose | ISO mapping |
|---|---|---|
| Issue (`CHG:` / `INC:` / `SEC:`) | Change request, risk, rollback, approval | 27001 A.8.32; 9001 8.5.6 |
| Pull request | Review, authorization, diff | 27001 A.8.32; 9001 8.5.6 |
| Commit SHA | Immutable implementation record | 27001 A.8.32 |
| Actions run | Build + test + deploy evidence | 27001 A.8.15, A.8.16; 9001 8.5.1 |
| Deploy evidence comment | Run URL, SHA, time, result on the issue | 27001 A.8.16 |
| Release tag | Version deployed to production | 27001 A.8.32; 9001 7.5 |
| Nonconformity issue | Incident and corrective action | 9001 8.7, 10.2 |

## How to reference a change

In a commit message or PR body use:

```
Closes #12
Fixes #12
Refs #12
```

`main` is the default branch, so closing keywords auto-close the issue when the
PR is merged. The deploy workflow also parses the merged commit message and
posts a comment with the run URL and commit SHA on every referenced issue.

If a deploy is re-run manually (`workflow_dispatch`), pass the issue number in
the `issue_number` input to attach evidence to it.

## Branch protection for `main` (configure in repository settings)

Repository → Settings → Branches → Add branch protection rule for `main`:

- [x] Require a pull request before merging
- [x] Require approvals: **1** (dismiss stale approvals on new commits)
- [x] Require status checks to pass before merging
- [x] Require conversation resolution
- [x] Do not allow bypassing the above settings
- [x] Restrict force pushes
- [x] Restrict deletions

The required status check is **`build`**. The workflow runs `build` on every
pull request and every push to `main`; the `deploy` job only runs after a push
to `main` (or a manual dispatch).

Equivalent API call (requires admin token):

```bash
curl -X PUT \
  -H "Authorization: Bearer $GITHUB_TOKEN" \
  -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/spaceallcorp/tcng/branches/main/protection \
  -d '{
    "required_status_checks": { "strict": true, "contexts": ["build"] },
    "enforce_admins": true,
    "required_pull_request_reviews": { "required_approving_review_count": 1, "dismiss_stale_reviews": true },
    "restrictions": null,
    "allow_force_pushes": false,
    "allow_deletions": false
  }'
```

> Enabling "Require a pull request" changes the current workflow: direct pushes
> to `main` stop deploying. That is intentional for ISO conformity and must be
> agreed with the team before enabling.

> Pull requests from forks cannot read repository secrets. Run the workflow from
> a branch in this repository so the `build` check can generate the production
> configuration.

## Deployment authorization (environment)

Repository → Settings → Environments → `production`:

- [x] Required reviewers (at least 1)
- [x] Prevent self-review
- [ ] (optional) Deployment branches: only `main`

The `deploy` job in `.github/workflows/main.yml` declares
`environment: production`, so an approval is required before each production
deployment once this is enabled. The build job does not require approval, so CI
still runs on every PR.

## Credential changes

Any change that adds, removes, rotates or relocates a credential must:

1. Open a `SEC:` issue (or a `CHG:` issue with a credentials section) using the
   issue template. List **secret names only**, never values.
2. Follow `CREDENTIALS_MIGRATION_PLAYBOOK.md` in order:
   **inventory → create secrets → remove from code → deploy/verify → rotate →
   revoke → prevent recurrence**.
3. Record the exposure, containment, rotation evidence, residual risk and
   rollback in the issue.
4. Merge through a PR, then let the deploy workflow post evidence and tag the
   release.
5. Update `CREDENTIALS_INVENTORY.md` when a secret is added or rotated.

The workflow validates every required secret and fails with a clear message if
one is missing or empty. There are no fallback values in source.

## Retention

- Keep issues and pull requests **open/closed indefinitely** (do not delete).
- Keep Actions logs/artifacts for the period defined in the ISMS (commonly
  12–36 months). Settings → Actions → General → Artifact and log retention.
- The build artifact is retained for 14 days by the workflow; increase it if
  the ISMS requires longer.
- Export the organization audit log periodically if required by the ISMS.
- Tag each production deploy, e.g. `v2026.11.24-8088d4a`.

## Access and secrets

- The repository is public: **never** put secrets in issues, PRs, commits or
  workflow logs.
- Use least-privilege tokens; rotate long-lived personal access tokens.
- Enable 2FA, secret scanning and push protection, and Dependabot alerts.
- Keep the repository's **secret scanning** and **push protection** enabled
  (Settings → Code security). A detected secret must become a `SEC:` issue.

## Related documents

- [`CREDENTIALS_MIGRATION_PLAYBOOK.md`](./CREDENTIALS_MIGRATION_PLAYBOOK.md) —
  controlling procedure for credential changes.
- [`CREDENTIALS_INVENTORY.md`](./CREDENTIALS_INVENTORY.md) — repo-specific
  inventory, secret names and rotation status (no values).
- [`changes/CHG-2026-11-24-credentials.md`](./changes/CHG-2026-11-24-credentials.md)
  — change record for the current credential migration.
