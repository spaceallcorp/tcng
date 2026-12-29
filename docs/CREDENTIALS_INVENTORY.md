# Credentials Inventory (no secret values)

This file tracks **which credentials exist, where they are used, and their
rotation status**. It must never contain a secret value. Values live only in
GitHub Actions repository secrets and in the provider consoles.

Related: [`CREDENTIALS_MIGRATION_PLAYBOOK.md`](./CREDENTIALS_MIGRATION_PLAYBOOK.md)
and [`CHANGE_MANAGEMENT.md`](./CHANGE_MANAGEMENT.md).

## Status summary

| Item | State |
|---|---|
| Hardcoded Firebase web config | Removed from `HEAD` by `CHG-2026-11-24`; old value remains in git history and **must be rotated** |
| Hardcoded Auth0 SPA values | Removed from `HEAD` by `CHG-2026-11-24`; client ID is public by design, still review restrictions |
| Hardcoded EmailJS values | Removed from `HEAD` by `CHG-2026-11-24`; rotate the three browser keys |
| Production config | Generated at build time from Actions secrets; fail-fast if any are empty |
| Repository secrets | **Verify/set all names below before merging** |
| History purge | Not performed; requires explicit approval (playbook phase 6) |

## Required repository secrets

Set these in **Settings → Secrets and variables → Actions → Repository
secrets** before merging the migration PR. The build fails with a clear message
if any is missing or empty.

### Firebase (Google Cloud console → APIs & Services → Credentials)

| Secret name | Used by | Notes |
|---|---|---|
| `FIREBASE_API_KEY` | `environment.firebase.apiKey` | Exposed in public history → rotate |
| `FIREBASE_AUTH_DOMAIN` | `environment.firebase.authDomain` | Identifier |
| `FIREBASE_PROJECT_ID` | `environment.firebase.projectId` | Identifier |
| `FIREBASE_STORAGE_BUCKET` | `environment.firebase.storageBucket` | Identifier |
| `FIREBASE_MESSAGING_SENDER_ID` | `environment.firebase.messagingSenderId` | Identifier |
| `FIREBASE_APP_ID` | `environment.firebase.appId` | Identifier |

### Auth0 (Auth0 dashboard → Applications)

| Secret name | Used by | Notes |
|---|---|---|
| `AUTH0_DOMAIN` | `environment.auth0.domain` | Public tenant domain |
| `AUTH0_CLIENT_ID` | `environment.auth0.clientId` | SPA client ID; public by design. No client secret is used in this app |

### EmailJS (EmailJS dashboard → Account / Email Services / Templates)

| Secret name | Used by | Notes |
|---|---|---|
| `EMAILJS_CONTACTO_PUBLIC_KEY` | `layout/contacto` | Browser key; restrict origins if available; rotate |
| `EMAILJS_SERVICOS_PUBLIC_KEY` | `paginas/contacto`, `layout/service-form` | Browser key; rotate |
| `EMAILJS_VAGAS_PUBLIC_KEY` | `layout/vagas-listar` | Browser key; rotate |
| `EMAILJS_CONTACTO_SERVICE_ID` | `layout/contacto` | Identifier |
| `EMAILJS_SERVICOS_SERVICE_ID` | `paginas/contacto`, `layout/service-form` | Identifier |
| `EMAILJS_VAGAS_SERVICE_ID` | `layout/vagas-listar` | Identifier |
| `EMAILJS_TEMPLATE_CONTACTO` | `layout/contacto` | Identifier |
| `EMAILJS_TEMPLATE_CONTACTO_PAGINA` | `paginas/contacto` | Identifier |
| `EMAILJS_TEMPLATE_SERVICO` | `layout/service-form` | Identifier |
| `EMAILJS_TEMPLATE_VAGA` | `layout/vagas-listar` | Identifier |

### WebDAV deploy account (hosting control panel)

| Secret name | Used by | Notes |
|---|---|---|
| `WEBDISK_USERNAME` | deploy job | Least-privilege account |
| `WEBDISK_PASSWORD` | deploy job | Rotate if ever exposed |

## Exposure record

| Credential | Where it appeared | Classification | Required action |
|---|---|---|---|
| Firebase web API key (project `acsa-458213`) | `src/app/app.config.ts`, `src/app/firebase.config.ts`, public `main` and history | Provider API key | Rotate in Google Cloud; apply API restrictions + HTTP referrers; enable App Check; review Firestore/Storage rules |
| Auth0 SPA client ID + tenant domain | `src/app/app.config.ts`, public history | Public client identifier | Review Allowed Callback/Logout URLs; rotate only if a client secret was ever exposed (none found) |
| EmailJS public keys (3 accounts) | Four form components, public history | Provider API key | Rotate the three keys; restrict origins if the plan allows; confirm templates/services still work |
| WebDAV username/password | Actions secrets only (no values found in source) | Server secret | Rotate if the account was ever shared outside Actions; use least privilege |

> The repo is public. Removing a value from `HEAD` does not revoke it. Rotation
> in the provider console is the control; history purge is defense in depth and
> is optional/destructive.

## Sequence for this migration

The playbook order is **secrets first, deletion second**. This branch already
contains the deletion, so before merging:

1. Set every secret name above (current values are still available from the
   previous commit/history — do not paste them into issues or logs).
2. Open the `CHG:`/`SEC:` issue from
   [`changes/CHG-2026-11-24-credentials.md`](./changes/CHG-2026-11-24-credentials.md).
3. Open the PR and let the `build` check pass.
4. Merge; approve the `production` deployment; verify the smoke test.
5. Rotate each exposed credential in the provider console, update the matching
   secret, and re-run the workflow (`workflow_dispatch`) — no commit needed.
6. Revoke the old credential and confirm it is rejected.
7. Update the status column in this inventory and attach evidence to the issue.

## Local development

Never commit real values. Create a private file:

```bash
cp src/environments/environment.development.example.ts \
   src/environments/environment.development.ts
# fill in your local development values
```

`src/environments/environment.development.ts` is gitignored. Production uses the
CI-generated `src/environments/environment.prod.ts`, which is also gitignored.

## Setting secrets without `gh`

Use the local helper (reads a gitignored `.secrets.env`, never prints values):

```bash
cp .secrets.env.example .secrets.env
# fill in values locally
GH_TOKEN=<admin token with repo scope> \
  python3 scripts/set_github_secrets.py --repo spaceallcorp/tcng --file .secrets.env
```

The script uses the GitHub REST API and libsodium sealed boxes, the same
mechanism as `gh secret set`. Delete `.secrets.env` when finished.

## Verification checklist

- [ ] All secret names exist and are non-empty.
- [ ] `git grep` finds no literals on `main`.
- [ ] Base64 decoding finds no credentials in tracked files.
- [ ] The build fails with a clear message when a required secret is removed (test on a scratch branch).
- [ ] Deploy run is green; smoke test passes.
- [ ] Live bundle is served as JavaScript; deep link returns 200.
- [ ] App data call works; browser console is clean.
- [ ] Old credential is rejected after rotation.
- [ ] Issue/PR closed with evidence; history-purge decision recorded.
