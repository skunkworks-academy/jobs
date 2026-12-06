# Academy Jobs in Dynamics 365

The Jobs directory runs on GitHub Pages. Its sign-in button opens the Academy Microsoft sign-in at `https://portal.skunkworksacademy.com/?workspace=jobs`. The private dashboards, authorised Azure Functions and Skunkie integration live in [the portal repository](https://github.com/skunkworks-academy/portal). The confirmed Dynamics environment is `https://sw.crm14.dynamics.com`.

## Directory reconciliation remains open

The [1 December owner clarification](https://github.com/skunkworks-academy/jobs/issues/16#issuecomment-7313357327) expected Dataverse in Skunkworks Digital. On 3 December, and again in a read-only check on 4 December, the pinned environment's `WhoAmI` endpoint returned HTTP 401 advertising Africa tenant `972e8de4-e365-43a3-99ec-c86a0cc249e8` and resource `https://sw.crm14.dynamics.com/`. Microsoft domain issuer metadata separately identifies Digital as `338a8916-80d9-467c-a94a-7f61d04ef7d5` and Africa as the advertised tenant. This is an unresolved environment-ownership discrepancy, not authorisation to change hosting or runtime settings.

Azure hosting and the Portal's home directory remain Digital under the repository's hosting contract. The Dataverse application must belong to the directory verified for the target environment; candidate sign-in tenants and the Function's hosting tenant do not determine that directory. Retain the existing tenant-qualified candidate ownership and home-tenant-only recruiter role checks. Before activation, an authorised administrator must record the environment ID, organisation ID, exact URL and actual directory together, then reconcile them with the intended environment. Do not grant Dataverse roles to the deployment identity merely to pass its preflight. See [Portal PR #213](https://github.com/skunkworks-academy/portal/pull/213).

Jobs health still returned HTTP 503 `setup_required` on 4 December. A passing PR validation run or successful Azure deployment does not establish authenticated Dataverse access or recruitment readiness. The Portal deployment resolver may derive a tenant from corroborated public evidence when no tenant variable is set, so do not run deployment as an inspection step.

## Set up the schema

Use a Power Platform customiser in the **dedicated South Africa environment**, **not** `SKUNKWORKS (default)` at `org5419d8b2.crm4.dynamics.com`. Open **Power Platform Admin Centre → Manage → Environments → Skunkworks South Africa**, verify the URL is exactly `https://sw.crm14.dynamics.com`, and confirm the environment's **actual Microsoft Entra Directory (tenant) ID** in its associated directory. Do not copy a historical partner/application ID into the tenant setting. The screenshot of the default environment does **not** establish the tenant ID of this dedicated environment.

Install `python -m pip install -r dataverse/requirements.txt`, sign in to the **verified tenant** using `az login --tenant YOUR_VERIFIED_TENANT_UUID --allow-no-subscriptions`, and select the existing Skunkworks publisher. An unmanaged solution may be specified with `--solution`. This CLI refuses all environment URLs except the pinned South Africa target, including during dry runs.

```sh
# Read-only inspection: no Dataverse changes
python dataverse/provision.py --tenant-id YOUR_VERIFIED_TENANT_UUID --publisher PUBLISHER_UNIQUE_NAME
# Apply is intentionally guarded and requires explicit production change approval
python dataverse/provision.py --tenant-id YOUR_VERIFIED_TENANT_UUID --publisher PUBLISHER_UNIQUE_NAME --apply --confirm-target
# Inspect an existing solution without changes
python dataverse/provision.py --tenant-id YOUR_VERIFIED_TENANT_UUID --solution SkunkworksAcademyJobs
```

Before any `--apply`, retain the dry-run output and confirm the **environment URL, verified tenant, publisher and solution** with the authorised administrator. `--confirm-target` is a guard, not authorisation to write production metadata. 

The final read verifies table fields and lookup targets. Export the resulting solution for your normal Power Platform release process. Provisioning creates metadata only. Evaluate retention and access policies for the candidate and application tables with the HR data owner.

| Table | Purpose |
| --- | --- |
| JobProfile | Candidate-selected name, contact email, location, target role and timestamped storage agreement |
| JobVacancy | Published job title, employer, location, role description and open or closed status |
| JobEntry | Candidate-owned activity, source, stage, next action and optional follow-up date. An Academy submission also references its vacancy and records the name and email the candidate agreed to share. |

## Connect the Azure Function

1. In the **verified Microsoft Entra directory associated with `https://sw.crm14.dynamics.com`**, register a dedicated single-tenant Jobs application. Add it as an application user in that Dynamics environment. Give it a custom role limited to the three Jobs tables with the Read, Create, Write, Append and Append To privileges needed for profiles, entries, vacancies and their lookups. Give those privileges sufficient depth for the records recruitment manages. The Azure Function runs in the Academy directory; its hosting tenant does not establish the Dataverse environment's tenant.
2. Create a client secret for the dedicated Jobs application in Microsoft Entra (**Certificates & secrets → Client secrets → New client secret**). Store its generated **Value**, rather than its Secret ID, in the Academy Azure Key Vault. Give the Function's system-assigned identity permission to read that secret and allow the Function App to reach the vault. Configure the following **GitHub Actions environment variables in the portal repository's `production` environment**, using verified values:

   | Variable | Required value |
   | --- | --- |
   | `JOBS_DATAVERSE_URL` | `https://sw.crm14.dynamics.com`, the approved dedicated environment |
   | `JOBS_DATAVERSE_TENANT_ID` | The environment's independently verified Microsoft Entra Directory (tenant) UUID |
   | `JOBS_DATAVERSE_PREFIX` | The existing solution publisher's prefix, confirmed by the read-only schema inspection |
   | `JOBS_DATAVERSE_CLIENT_ID` | The dedicated single-tenant Jobs application's client UUID in that verified directory |
   | `JOBS_DATAVERSE_SECRET_URI` | The versionless Key Vault URI for that application's credential |

   The tenant UUID is mandatory even though the URL defaults to the approved environment. Missing or invalid tenant configuration fails closed as `setup_required`; do not substitute the hosting tenant, application ID or an inferred directory ID. Deployment converts the secret URI into a Key Vault reference for `JOBS_DATAVERSE_CLIENT_SECRET`; the Function resolves the credential server-side. Keep the credential value out of repository variables, issues and logs. For rotation, create a replacement client secret on the same Jobs application and store its generated value as a new version of the same Key Vault secret. Refresh the Function's Key Vault reference and restart the Function App to clear cached credentials and access tokens. Verify that `/api/health/jobs` returns HTTP 200 with `ready` using the refreshed configuration before revoking the previous application secret.
3. Enable the `Jobs.Recruiter` user app role on the existing Academy Entra registration and assign it to the authorised HR group. The portal repository includes the role in its desired-state configuration. Candidate accounts can use the existing personal or work/school sign-in.
4. Run the Portal [API deployment workflow](https://github.com/skunkworks-academy/portal/blob/main/.github/workflows/deploy-azure-function.yml) to apply the configured production environment variables, then publish the web client. Check `https://api.skunkworksacademy.com/api/health/jobs`. HTTP 200 with `ready` confirms the Function could read all three tables. HTTP 503 with `setup_required` identifies missing or invalid connection configuration. HTTP 503 with `unavailable` identifies a failed connection or table read. Complete the readiness check and the following acceptance checks before publishing the Jobs entry. Sign in with two test candidates and one recruiter. Save one private tracker entry and submit one test application. Verify that each candidate sees only their own records, that HR sees only the submitted application, that closing a vacancy prevents new submissions, and that sign-out clears the workspace.

The [Portal identity readiness guide](https://github.com/skunkworks-academy/portal/blob/main/docs/jobs-dataverse-identity-readiness.md) records the environment verification and runtime acceptance requirements. The [authenticated metadata preflight](https://github.com/skunkworks-academy/portal/blob/main/docs/jobs-dataverse-access-preflight.md) uses the separate deployment identity: success establishes limited metadata access, not runtime permissions or Jobs readiness. If that identity is refused, use an authorised Power Platform administrator for the read-only schema inspection; do not grant broad access merely to pass the audit.

External services open only when selected. Candidate profiles stay in Dynamics. Skunkie's career guide answers typed questions on the candidate's device. Eligible accounts can switch to Azure AI chat. Sending in that mode shares the question, recent AI chat messages and a fixed jobs page label. The local guide conversation, candidate profile, private tracker and HR records stay outside the AI context.

[Microsoft documentation for Dataverse application users](https://learn.microsoft.com/en-us/power-platform/admin/manage-application-users) · [Dataverse Python SDK metadata](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/sdk-python/metadata) · [Conditional writes](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/perform-conditional-operations-using-web-api).

[Microsoft guidance for adding application credentials](https://learn.microsoft.com/en-us/entra/identity-platform/how-to-add-credentials) · [Microsoft guidance for single-tenant Dataverse applications](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/use-single-tenant-server-server-authentication) · [Key Vault references for Azure Functions](https://learn.microsoft.com/en-us/azure/app-service/app-service-key-vault-references).
