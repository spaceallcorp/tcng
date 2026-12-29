# CHG-2026-11-24 — Move credentials out of source and add change controls

> **Draft issue body.** Open this as a `CHG:` issue (or `SEC:` if treated as an
> exposure incident) before merging the migration PR, then add the issue number
> to the PR body (`Closes #<n>`). This file is the retained copy of the record.

## Summary

Move hardcoded Firebase, Auth0 and EmailJS values out of the Angular source and
generate the production environment file at build time from GitHub Actions
secrets. Add fail-fast secret validation, a post-deploy smoke test, deploy
evidence comments, release tags, and the change-management records (issue forms
and PR template) adapted to the `main` deploy branch.

## Scope

- `src/environments/*` — typed configuration model, tracked placeholders, private
  local file, CI-generated production file.
- `src/app/app.config.ts`, `src/app/firebase.config.ts` — read from `environment`.
- Four EmailJS call sites — read service/template/public key from `environment`.
- `.github/workflows/main.yml` — PR build, fail-fast injection, `production`
  environment approval, smoke test, evidence comment, release tag.
- `.github/ISSUE_TEMPLATE/*`, `.github/PULL_REQUEST_TEMPLATE.md` — change,
  incident and exposure records.
- `docs/CHANGE_MANAGEMENT.md`, `docs/CREDENTIALS_INVENTORY.md` — process and
  inventory adapted to `main`.
- `scripts/set_github_secrets.py`, `.secrets.env.example` — helper to create the
  secrets without `gh`.

## Risk

**High** for the first deploy: a missing/empty secret, an EmailJS mapping error,
or a rotated key can break contact forms or app data calls. The build now fails
before deploying if any secret is missing, and the post-deploy smoke test checks
the home page, the hashed bundle, a deep link, sitemap and robots. The old
credentials remain valid until rotation, so rollback is possible.

## Rollback

1. Revert the migration commit on `main` (or redeploy the previous tag).
2. The previous values still exist in git history and in the provider consoles,
   so the reverted build works.
3. Secrets remain configured; no secret rollback is needed for a code revert.
4. Never roll back to a version that reintroduces hardcoded credentials without
   a new `SEC:` record and a rotation plan.

## Verification

- [ ] `build` status check green on the PR.
- [ ] Deploy run green after `production` approval.
- [ ] Live `main-*.js` served as `text/javascript`.
- [ ] `https://telcables.ng/` and `/contact` return 200.
- [ ] `sitemap.xml` and `robots.txt` return 200.
- [ ] Contact, service-request and careers forms send successfully (EmailJS).
- [ ] Firestore data call succeeds; browser console is clean.
- [ ] No placeholder values in the bundle.
- [ ] Old credentials rejected after rotation.

## Credentials impact

- 18 application secrets + 2 WebDAV secrets (names in
  `docs/CREDENTIALS_INVENTORY.md`); no values in source, issues or logs.
- Exposed Firebase web key and EmailJS browser keys are treated as compromised
  and must be rotated after the first successful deploy.
- Auth0 client ID is a public SPA identifier; review allowed URLs.
- History purge is **not** included; it needs separate approval (destructive,
  rewrites SHAs).

## Residual actions

- [ ] Rotate Firebase key; apply API restrictions, HTTP referrers, App Check.
- [ ] Rotate the three EmailJS public keys; restrict origins if available.
- [ ] Review Firestore/Storage rules (`allow read, write: if true` is a breach).
- [ ] Decide on history purge (`git filter-repo`) with the ISMS owner.
- [ ] Enable branch protection for `main` and `production` environment reviewers.
- [ ] Enable secret scanning + push protection.

## Approval

- Implementer: _to fill_
- Approver (must differ): _to fill_
- Date: _to fill_
