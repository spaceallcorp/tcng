#!/usr/bin/env python3
"""Create or update GitHub Actions repository secrets without the `gh` CLI.

Reads a gitignored `.secrets.env` file (KEY=VALUE lines), validates that every
required name is present and non-empty, then encrypts each value with the
repository public key (libsodium sealed box) and PUTs it to the GitHub API.

Values are never printed. The same mechanism as `gh secret set` is used.

Usage:
  GH_TOKEN=<admin token with repo scope> \
    python3 scripts/set_github_secrets.py --repo spaceallcorp/tcng --file .secrets.env

  # Names only:
  GH_TOKEN=... python3 scripts/set_github_secrets.py --repo spaceallcorp/tcng --list
"""

from __future__ import annotations

import argparse
import base64
import ctypes
import ctypes.util
import json
import os
import stat
import sys
import urllib.error
import urllib.request
from pathlib import Path

REQUIRED = [
    "FIREBASE_API_KEY",
    "FIREBASE_AUTH_DOMAIN",
    "FIREBASE_PROJECT_ID",
    "FIREBASE_STORAGE_BUCKET",
    "FIREBASE_MESSAGING_SENDER_ID",
    "FIREBASE_APP_ID",
    "AUTH0_DOMAIN",
    "AUTH0_CLIENT_ID",
    "EMAILJS_CONTACTO_PUBLIC_KEY",
    "EMAILJS_SERVICOS_PUBLIC_KEY",
    "EMAILJS_VAGAS_PUBLIC_KEY",
    "EMAILJS_CONTACTO_SERVICE_ID",
    "EMAILJS_SERVICOS_SERVICE_ID",
    "EMAILJS_VAGAS_SERVICE_ID",
    "EMAILJS_TEMPLATE_CONTACTO",
    "EMAILJS_TEMPLATE_CONTACTO_PAGINA",
    "EMAILJS_TEMPLATE_SERVICO",
    "EMAILJS_TEMPLATE_VAGA",
    "WEBDISK_USERNAME",
    "WEBDISK_PASSWORD",
]

SEALBYTES = 48
API = "https://api.github.com"


def parse_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    for lineno, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if "=" not in line:
            raise SystemExit(f"{path}:{lineno}: expected KEY=VALUE")
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        values[key] = value
    return values


def load_libsodium() -> ctypes.CDLL:
    name = ctypes.util.find_library("sodium") or "libsodium.so.23"
    try:
        lib = ctypes.CDLL(name)
    except OSError as exc:
        raise SystemExit(
            "libsodium is required. Install it (libsodium23) or use `gh secret set`."
        ) from exc
    lib.sodium_init()
    lib.crypto_box_seal.argtypes = [
        ctypes.c_char_p,
        ctypes.c_char_p,
        ctypes.c_ulonglong,
        ctypes.c_char_p,
    ]
    lib.crypto_box_seal.restype = ctypes.c_int
    return lib


def seal(lib: ctypes.CDLL, message: bytes, public_key: bytes) -> str:
    out = ctypes.create_string_buffer(len(message) + SEALBYTES)
    if lib.crypto_box_seal(out, message, len(message), public_key) != 0:
        raise SystemExit("libsodium crypto_box_seal failed")
    return base64.b64encode(out.raw).decode("ascii")


def api(token: str, method: str, path: str, data: dict | None = None) -> tuple[int, dict]:
    body = json.dumps(data).encode("utf-8") if data is not None else None
    request = urllib.request.Request(
        API + path,
        method=method,
        data=body,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "tcng-secrets-helper",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            payload = response.read().decode("utf-8")
            return response.status, json.loads(payload) if payload else {}
    except urllib.error.HTTPError as exc:
        payload = exc.read().decode("utf-8", "replace")
        raise SystemExit(f"GitHub API {method} {path} failed: {exc.code} {payload}") from exc


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", required=True, help="owner/repo")
    parser.add_argument("--file", default=".secrets.env", help="KEY=VALUE file (gitignored)")
    parser.add_argument("--list", action="store_true", help="list existing secret names and exit")
    parser.add_argument("--dry-run", action="store_true", help="validate only; do not call the API")
    args = parser.parse_args()

    if "/" not in args.repo:
        raise SystemExit("--repo must be owner/repo")

    if args.list:
        token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
        if not token:
            raise SystemExit("Set GH_TOKEN (or GITHUB_TOKEN) to an admin token with repo scope.")
        _, data = api(token, "GET", f"/repos/{args.repo}/actions/secrets")
        for secret in data.get("secrets", []):
            print(secret["name"])
        return 0

    path = Path(args.file)
    if not path.exists():
        raise SystemExit(f"{path} not found. Copy .secrets.env.example and fill it in.")

    mode = path.stat().st_mode
    if mode & (stat.S_IRWXG | stat.S_IRWXO):
        print(f"⚠️  {path} is readable by group/others; run: chmod 600 {path}")

    values = parse_env_file(path)
    missing = [name for name in REQUIRED if not values.get(name, "").strip()]
    unknown = sorted(set(values) - set(REQUIRED))
    if missing:
        print("❌ Missing or empty required secrets: " + ", ".join(missing))
        return 1
    if unknown:
        print("ℹ️  Ignoring unknown entries: " + ", ".join(unknown))

    if args.dry_run:
        print(f"✅ All {len(REQUIRED)} required secrets are present and non-empty (dry run).")
        return 0

    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if not token:
        raise SystemExit("Set GH_TOKEN (or GITHUB_TOKEN) to an admin token with repo scope.")

    _, pk = api(token, "GET", f"/repos/{args.repo}/actions/secrets/public-key")
    public_key = base64.b64decode(pk["key"])
    key_id = pk["key_id"]
    lib = load_libsodium()

    for name in REQUIRED:
        status, _ = api(
            token,
            "PUT",
            f"/repos/{args.repo}/actions/secrets/{name}",
            {
                "encrypted_value": seal(lib, values[name].encode("utf-8"), public_key),
                "key_id": key_id,
            },
        )
        print(f"{'✅' if status in (201, 204) else '❌'} {name} ({status})")

    print(f"✅ Done. {len(REQUIRED)} secrets written to {args.repo}. Values were never printed.")
    print("   Delete the local .secrets.env file when finished.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
