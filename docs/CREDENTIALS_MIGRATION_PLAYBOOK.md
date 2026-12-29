# Credentials Migration Playbook

**Moving hardcoded credentials out of a public repository and into GitHub Actions secrets — safely.**

Use this when a project has API keys, client IDs, service IDs or tokens committed in
source, workflows or environment files. It is written to be copied into another
repository; replace every `<placeholder>`.

---

## 1. When to use

- Credentials appear in `*.ts`, `*.js`, `*.json`, `*.yml`, `.env`, `environment*.ts`, docs or commits.
- A public repository contains values that should only live in CI/CD.
- You need an auditable change for **ISO/IEC 27001:2022 A.8.32 / A.5.17** and
  **ISO 9001:2015 8.5.6 / 7.5**.

## 2. Principles

1. **Secrets first, deletion second.** Put the values into Actions secrets *before*
   removing them from code, otherwise the next deploy builds an empty config.
2. **Fail fast.** If a required secret is missing, the build must stop with a clear
   message — never deploy a half-configured app.
3. **Base64 is not encryption.** Moving values to base64 only obscures them; treat any
   value that was committed as **compromised**.
4. **Rotate.** Removing a value from `HEAD` does not revoke it. Rotation is the control.
5. **The client is public.** Firebase web keys, Auth0 SPA client IDs, EmailJS public
   keys and TinyMCE browser keys are shipped to browsers by design. The compliance goal
   is *no credentials in source control* + *restricted keys* + *server-side rules*.
6. **One change, one record.** Issue → PR → deploy run → evidence comment.

---

## 3. Phase 0 — Inventory

### 3.1 Current trees (all branches)

```bash
# Literal key patterns — extend this list for your providers
git grep -nE 'AIzaSy[0-9A-Za-z_-]{20,}|sk_[A-Za-z0-9]{20,}|pk_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----' \
  $(git for-each-ref --format='%(refname)' refs/heads refs/remotes) -- .

# Provider identifiers that are easy to miss
git grep -nE 'apiKey|clientId|clientSecret|serviceId|templateId|publicKey|senderId|appId|projectId' -- .
```

### 3.2 Base64 / encoded copies

Values are often stored base64-encoded (`_k`, `_d`, …). Decode every candidate:

```bash
python3 - <<'PY'
import re, base64, subprocess
files = subprocess.run(["git","ls-files"],capture_output=True,text=True).stdout.split()
for f in files:
    try: t = open(f, encoding="utf-8", errors="ignore").read()
    except Exception: continue
    for c in re.findall(r"['\"]([A-Za-z0-9+/]{20,}={0,2})['\"]", t):
        try: d = base64.b64decode(c + "=" * (-len(c) % 4)).decode("utf-8", "ignore")
        except Exception: continue
        if any(x in d for x in ("AIza", "firebaseapp.com", "amazonaws.com", "auth0.com")):
            print(f, "->", d[:80])
PY
```

### 3.3 History (important)

`HEAD` being clean does **not** mean the secret is private.

```bash
git log --all -p -S 'AIzaSy' -- . | head -100
# or scan every blob:
git rev-list --all | while read c; do git grep -l 'AIzaSy' "$c" -- . 2>/dev/null; done | sort -u
```

### 3.4 Classify what you found

| Category | Examples | Action |
|---|---|---|
| Server secret | DB password, private key, PAT, WebDAV password | **Rotate immediately**, secrets only |
| Provider API key | Firebase web key, TinyMCE, EmailJS public key, Auth0 SPA client ID | Move to secrets, restrict in provider console, rotate |
| Identifier (not secret) | Firebase `projectId`, `messagingSenderId`, `appId`, Auth0 domain | May stay public, but keep consistent in config |
| CI credential | Deploy username/password | Secrets only, least privilege |

---

## 4. Phase 1 — Create the secrets (before deleting anything)

### 4.1 With GitHub CLI (simplest, if available)

```bash
gh secret set FIREBASE_API_KEY --repo <owner>/<repo>
gh secret set FIREBASE_AUTH_DOMAIN --repo <owner>/<repo>
# ... one per secret; paste the value when prompted
gh secret list --repo <owner>/<repo>
```

### 4.2 Without `gh` — REST API + libsodium

GitHub requires a **libsodium sealed box**. Example (Python + `libsodium.so`):

```python
import base64, ctypes, json, urllib.request

REPO = "<owner>/<repo>"
TOKEN = "<admin PAT with repo scope>"          # do not commit
VALUES = {"FIREBASE_API_KEY": "<value>", "...": "..."}  # fill from inventory

lib = ctypes.cdll.LoadLibrary("libsodium.so.23")
lib.sodium_init()
lib.crypto_box_seal.argtypes = [ctypes.c_char_p, ctypes.c_char_p, ctypes.c_ulonglong, ctypes.c_char_p]
lib.crypto_box_seal.restype = ctypes.c_int

def api(method, path, data=None):
    req = urllib.request.Request("https://api.github.com" + path, method=method,
        data=json.dumps(data).encode() if data else None,
        headers={"Authorization": "Bearer " + TOKEN, "Accept": "application/vnd.github+json",
                 "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "migration"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status, (json.loads(r.read().decode() or "{}"))

_, pk = api("GET", f"/repos/{REPO}/actions/secrets/public-key")
pub = base64.b64decode(pk["key"])

def seal(msg: bytes) -> str:
    out = ctypes.create_string_buffer(len(msg) + 48)
    assert lib.crypto_box_seal(out, msg, len(msg), pub) == 0
    return base64.b64encode(out.raw).decode()

for name, value in VALUES.items():
    print(name, api("PUT", f"/repos/{REPO}/actions/secrets/{name}",
                    {"encrypted_value": seal(value.encode()), "key_id": pk["key_id"]})[0])
```

If `libsodium` is not installed: `python3 -m pip install pynacl` (or use `gh secret set`).

### 4.3 Verify names (values are never readable)

```bash
gh secret list --repo <owner>/<repo>
# or: GET /repos/<owner>/<repo>/actions/secrets  (names only)
```

---

## 5. Phase 2 — Remove from code

### 5.1 Workflow: read secrets and fail fast

Replace fallback literals with a hard stop:

```yaml
- name: Inject configuration
  run: |
    RAW_KEY="${{ secrets.FIREBASE_API_KEY }}"
    RAW_DOMAIN="${{ secrets.FIREBASE_AUTH_DOMAIN }}"
    # ... one per value

    missing=""
    require_secret() { [ -n "$2" ] || missing="$missing $1"; }
    require_secret FIREBASE_API_KEY "$RAW_KEY"
    require_secret FIREBASE_AUTH_DOMAIN "$RAW_DOMAIN"
    if [ -n "$missing" ]; then
      echo "❌ Missing required repository secrets:$missing"
      echo "   Settings → Secrets and variables → Actions"
      exit 1
    fi
```

Rules:
- Never add `|| 'default'` or `[ -z ... ] && RAW="..."` fallbacks.
- Never `echo` the value.
- Keep the generated file out of git (`environment.prod.ts` in `.gitignore`).

### 5.2 Environment files

- Track only placeholders in `environment.ts` / `environment.example.ts`.
- Generate the production file at build time from secrets.
- Local developers use a private, **uncommitted** copy.
- Remove real TinyMCE/EmailJS/Auth0 values from tracked files too.

### 5.3 Prove the tree is clean

```bash
git grep -nE '<pattern-1>|<pattern-2>' -- . || echo "no literals"
# re-run the base64 decoder from 3.2
```

---

## 6. Phase 3 — Ship safely

1. Open a change issue (`CHG:`) or `SEC:` issue with exposure, action, residual risk, rollback.
2. Branch + PR; link the issue (`Closes #<n>`).
3. Merge to the **deploy branch** (`<prod-branch>`).
4. Watch the run: secret injection → build → deploy → smoke test.
5. Verify live:
   - new `main-*.js` hash served as `text/javascript`
   - deep link returns 200
   - the app's real data call works (e.g. Firestore request)
   - browser console has no errors

> If the bundle hash **does not change**, check whether the secret values are identical
> to the old ones. Identical values produce an identical bundle — the deploy still ran.

---

## 7. Phase 4 — Clean the default branch

`HEAD` of every branch is public, not just the deploy branch.

```bash
git grep -nE '<pattern>' origin/<default-branch> -- .
```

If the default branch is an ancestor of the deploy branch:

```bash
git merge-base --is-ancestor origin/<default-branch> origin/<prod-branch> \
  && git push origin origin/<prod-branch>:<default-branch>   # fast-forward, no deploy
```

Otherwise cherry-pick the sanitization commit or apply the same edits.

---

## 8. Phase 5 — Rotate (the actual fix)

For each credential:

1. Create a **new** credential in the provider console.
2. Restrict it where supported:
   - HTTP referrers / allowed origins (`https://<site>/*`)
   - API allowlist (only what the app uses)
   - expiry / least privilege / IP allowlist for server keys
3. Update the matching GitHub secret.
4. Redeploy and verify.
5. **Revoke the old credential.**
6. Confirm the old one is rejected (`API_KEY_INVALID`, 401/403).

Recommended order if you can create new values up front:

```
new credential → set secret → deploy → verify → revoke old
```

If you must remove the code first (what we did):

```
current value → set secret → remove code → deploy → verify
→ rotate → update secret → deploy → verify → revoke old
```

### Provider-specific notes

| Provider | Where to rotate | Also do |
|---|---|---|
| Firebase / Google Cloud | APIs & Services → Credentials | API restrictions, HTTP referrers, App Check |
| Auth0 SPA | Applications → rotate client secret if used; client ID is public | Allowed Callback/Logout URLs |
| TinyMCE | Account → API key | Domain allowlist |
| EmailJS | Account → API keys / services | Restrict origin if available |
| WebDAV/FTP | Hosting control panel | Least-privilege account |

---

## 9. Phase 6 — History purge (optional, destructive)

Rotation makes old values useless. A history rewrite removes them from `git log`,
but it rewrites every SHA, breaks open PRs/forks and requires a force-push.

```bash
# Work on a mirror first
git clone --mirror https://github.com/<owner>/<repo>.git repo.git
cd repo.git
git filter-repo --replace-text <(printf 'literal-value==>REDACTED\n')
git push --force
```

Only do this with explicit approval. GitHub caches and forks may retain blobs.
**Rotation is the control; purge is defense in depth.**

---

## 10. Phase 7 — Prevent recurrence

- Enable **secret scanning** and **push protection** (Settings → Code security).
- Add a pre-commit hook / CI grep for key patterns.
- Protect the deploy branch: PR + review + status checks.
- Use a `production` environment with required reviewers.
- Use a **fine-grained PAT** for automation, short expiry, least privilege.
- Enable **App Check** and review Firestore/Storage rules (`allow read, write: if true` is a breach).
- Keep an evidence trail: issue → PR → run → deploy comment → release tag.

---

## 11. Verification checklist

- [ ] Required secret names exist in the repo.
- [ ] `git grep` finds no literals on the deploy branch **and** the default branch.
- [ ] Base64 decoding finds no credentials in tracked files.
- [ ] Build fails with a clear message when a secret is removed (test on a scratch branch).
- [ ] Deploy run is green.
- [ ] Live bundle is served correctly; app data calls work; console is clean.
- [ ] Old credential is rejected after rotation.
- [ ] Issue and PR are closed with evidence; residual actions have their own issue.

---

## 12. Rollback

- The previous commit on the deploy branch can be redeployed.
- Secrets remain configured, so reverting the code is safe.
- If a deploy used a bad secret, update the secret and re-run the workflow — no code change needed.
- Never roll back to a version that reintroduces hardcoded credentials.

---

## 13. ISO mapping

| Control | What satisfies it |
|---|---|
| ISO/IEC 27001 A.8.32 | Issue + PR + approved change + rollback |
| ISO/IEC 27001 A.5.17 | Credentials in a secret store, rotated, restricted |
| ISO/IEC 27001 A.8.28 | No secrets in source; fail-fast configuration |
| ISO/IEC 27001 A.8.31 | Dev/prod separation via generated environment |
| ISO/IEC 27001 A.8.15 / A.8.16 | CI logs, deploy evidence, monitoring |
| ISO 9001 8.5.6 | Controlled change with verification |
| ISO 9001 7.5 | Issue/PR/run retained as documented information |
| ISO 9001 8.7 / 10.2 | Nonconformity + corrective action (exposure incident) |

---

## 14. Gotchas learned the hard way

1. **Empty secret ≠ missing secret.** `${{ secrets.X }}` becomes an empty string; the build
   succeeds and produces a blank/broken app. Always validate non-empty.
2. **Base64 in the bundle is not protection.** A 52-char blob decodes to the key in one line.
3. **The default branch matters.** Closing keywords (`Closes #n`) only auto-close issues when
   the PR targets the **default** branch. If you deploy from `prod`, close them explicitly.
4. **Fallbacks defeat the purpose.** A hardcoded fallback reintroduces the credential and
   hides missing-secret errors.
5. **Re-running a workflow applies new secrets** — no commit needed.
6. **Identical secret values produce an identical bundle hash.** Don't assume the deploy
   didn't run.
7. **A Firebase web key is always in the client bundle.** Restrict it, enable App Check,
   lock down rules; don't chase "remove it from the browser".
8. **Rotate in the provider console** — removing from the repo does not revoke anything.
