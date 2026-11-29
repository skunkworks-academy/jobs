# Verified vacancy publication policy

The public directory at `/public/jobsites.json` lists *platforms*, not individual jobs.
The separate `/public/verified-vacancies.json` contains **only independently reviewed individual vacancies**.
An empty array is intentional until there is a verified listing; do not seed sample or invented jobs.

A reviewer must confirm:
1. The position exists on the employer's official site or an authorised recruitment service.
2. Its employer, title, location, application destination and closing date are authentic.
3. The opportunity is current, and the link is a publicly accessible HTTPS URL.
4. Nobody is charged a placement fee or asked to submit sensitive records to Skunkworks.
5. The listing has a stable, unique `id`, `reviewedAt` (UTC date), `reviewedBy` (reviewer handle),
   `expiresAt` (UTC closing date), `sourceUrl`, `applyUrl`, `title`, `employer`, `location`,
   and optional `workMode` ("Remote", "Hybrid", "Onsite").

## Candidate intake (private, never commit to this public repository)

Keep AI-discovered records and evidence in an access-controlled workspace. Each candidate uses the existing required fields, the exact reviewer marker `ai-precheck-not-human-approved`, and no `approval` property. Validate a local candidate file:

```sh
node scripts/validate-verified-vacancies.mjs --candidate /private/path/verified-vacancies.CANDIDATE.json
```

This checks shape, uniqueness, URLs and dates only. It neither checks a live website nor confirms human approval. Never copy the entire candidate file into the public feed.

## Human review and publication

For each vacancy independently reconfirm the employer/authorised recruiter, title, location, application destination, closing date and active status. Confirm no placement fee and that applicants submit directly to the employer, not the Academy. Keep detailed evidence private. A designated human reviewer records their actual GitHub handle and UTC review date, adds the approval attestation, and submits only the approved public metadata in a PR.

Required additional field (illustrative schema, not a real approval):

```json
{
  "approval": {
    "status": "approved",
    "sourceType": "employer",
    "sourceConfirmed": true,
    "applicationConfirmed": true,
    "closingConfirmed": true,
    "noPlacementFee": true,
    "privacyConfirmed": true
  }
}
```

The other sourceType is `authorised-recruiter`. If the employer specifies a closing time, supply `closesAt` in UTC ISO format (YYYY-MM-DDTHH:mm:ssZ); `expiresAt` must be the same UTC date. If only a date is supplied, expiry is end-of-day UTC; verify local deadlines before applying. For example 16:00 SAST converts to 14:00 UTC. A review is valid for at most 30 days.

Run `node scripts/validate-verified-vacancies.mjs` and `node --test scripts/test-vacancy-policy.mjs`. The shared policy rejects AI-only markers, incomplete attestations, malformed dates, duplicates and invalid URL forms. Expired/stale entries are hidden in the browser. A daily read-only GitHub Actions audit fails when stale or expired records remain; maintainers remove or genuinely re-review them in a separate PR. Deployments validate structure and approval even when old records remain; feed-changing PRs additionally reject inactive records.

### Mandatory repository administration before first publication

An attestation is self-declared data, not proof of identity. Configure a main-branch ruleset requiring pull requests, at least one independent approval by a designated Academy human reviewer (CODEOWNERS on the feed and policy/workflow files, with code-owner review required), dismissal of stale approvals and approval of the most recent reviewable push. Require the validation and Pages validation checks, restrict bypass and direct pushes, and review ruleset effectiveness. Do not treat a bot approval, AI attestation or a passing CI run as human approval. This code change does not configure those controls.

A vacancy's publication is not a guarantee of employment, recruitment or availability. Learner application records remain private in the Academy portal's Career & jobs workspace. No candidate files, CVs, personal information or evidence registers belong in this public repository.
