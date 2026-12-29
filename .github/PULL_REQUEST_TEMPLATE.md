## Summary

<!-- What changed and why? -->

## Linked change record

Closes #

<!-- The PR must reference the approved CHG:/INC:/SEC: issue. -->

## Type of change

- [ ] Feature
- [ ] Bug fix
- [ ] Security / credentials
- [ ] CI/CD or infrastructure
- [ ] Documentation only

## Risk and rollback

<!-- Blast radius, detection, and exact rollback steps. -->

## Verification

- [ ] `build` status check is green
- [ ] Production build uses the generated `environment.prod.ts` (no hardcoded values)
- [ ] Deploy run is green and the post-deploy smoke test passed
- [ ] Live bundle is served as JavaScript; deep link returns 200
- [ ] App data call works and the browser console is clean
- [ ] Rollback plan is documented on the linked issue

## Credentials checklist (security changes only)

- [ ] Secret **names** are listed; no values appear in this PR, commits or logs
- [ ] Missing/empty secrets fail the build (fail-fast), with no fallbacks
- [ ] Provider-side restrictions applied (HTTP referrers / allowed origins / API allowlist)
- [ ] Old credential rotated **and** revoked; old value is rejected
- [ ] Residual risk and follow-up issue are recorded

## Reviewer sign-off

- [ ] I reviewed the diff and the linked change record
- [ ] I am not the implementer
- [ ] The change is authorized for production
