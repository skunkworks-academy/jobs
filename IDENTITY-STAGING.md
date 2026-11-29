# Jobs identity staging pilot

Production remains on its existing navigation. The staging-only build copies a pinned canonical shell revision 308f76c7ff023e4d4ebaa675857a31d3af977cea and enables the identity flags only at https://jobs-identity-staging.skunkworksacademy.com. The artifact is not a Pages deployment and must not be uploaded to the production repository.

## Deployment prerequisites

- Existing dedicated Azure static origin and BFF Function origin, independently authorised and isolated from production.
- Exact Entra confidential-web callback for the Jobs staging hostname, dedicated Key Vault references and managed identity Table Storage RBAC.
- Microsoft-managed same-origin HTTPS edge: route /session and /auth/* to /api/session and /api/auth/* respectively, preserving original host and protocol, replacing untrusted forwarding headers and injecting the server-only edge secret; disable caching. No CORS credential forwarding or parent-domain cookies.
- All other paths route to the staged static artifact; retain required MIME types including application/javascript for .mjs.
- Run Portal's staging deployment preflight and live anonymous/negative-path gate before enabling browser flags.
- Establish a second staged BFF property sharing the staging subject/revocation store. Sign in with a designated workforce test user; verify Safari, Edge, Chrome, iOS and Android on real supported devices. Test account switch, expiry, logout, revocation, back/forward, browser privacy settings and Entra MFA.
- Existing portal SPA and non-BFF properties are not migrated by this artifact. Do not label the staged sign-out as universal.

CI uses Playwright engines and simulated IdP/BFF responses; it does not authenticate to Entra or verify Azure routes. Never publish candidate vacancy files or personal data. The workflow uploads a temporary staging artifact only.
