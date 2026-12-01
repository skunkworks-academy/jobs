# Academy Jobs in Dynamics 365

The Jobs directory runs on GitHub Pages. Its sign-in button opens the Academy Microsoft sign-in at `https://portal.skunkworksacademy.com/?workspace=jobs`. The private dashboards, authorised Azure Functions and Skunkie integration live in [the portal repository](https://github.com/skunkworks-academy/portal). The confirmed Dynamics environment is `https://sw.crm14.dynamics.com`.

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

1. In the Skunkworks South Africa directory register a dedicated single-tenant Jobs application. Add it as an application user in the confirmed Dynamics environment. Give it a custom role limited to the three Jobs tables with the Read, Create, Write, Append and Append To privileges needed for profiles, entries, vacancies and their lookups. Give those privileges sufficient depth for the records recruitment manages. The Azure Function runs in the Academy directory.
2. Store the Jobs application's credential in the Academy Azure Key Vault. Give the Function's system-assigned identity permission to read that secret and allow the Function App to reach the vault. In the portal repository's production environment set `JOBS_DATAVERSE_CLIENT_ID` to the South African application ID, `JOBS_DATAVERSE_SECRET_URI` to its versionless Key Vault secret URI and `JOBS_DATAVERSE_PREFIX` to the publisher prefix printed by the schema setup. The Function resolves the credential server-side. Deployment uses the confirmed environment by default. Rotate the credential by updating the vault secret and refreshing the Function's Key Vault reference.
3. Enable the `Jobs.Recruiter` user app role on the existing Academy Entra registration and assign it to the authorised HR group. The portal repository includes the role in its desired-state configuration. Candidate accounts can use the existing personal or work/school sign-in.
4. Check `https://api.skunkworksacademy.com/api/health/jobs`. HTTP 200 with `ready` confirms the Function could read all three tables. HTTP 503 with `setup_required` identifies missing configuration. HTTP 503 with `unavailable` identifies a failed connection or table read. Publish the portal API and web client before publishing the Jobs entry. Sign in with two test candidates and one recruiter. Save one private tracker entry and submit one test application. Verify that each candidate sees only their own records, that HR sees only the submitted application, that closing a vacancy prevents new submissions, and that sign-out clears the workspace.

External services open only when selected. Candidate profiles stay in Dynamics. Skunkie's career guide answers typed questions on the candidate's device. Eligible accounts can switch to Azure AI chat. Sending in that mode shares the question, recent AI chat messages and a fixed jobs page label. The local guide conversation, candidate profile, private tracker and HR records stay outside the AI context.

[Microsoft documentation for Dataverse application users](https://learn.microsoft.com/en-us/power-platform/admin/manage-application-users) · [Dataverse Python SDK metadata](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/sdk-python/metadata) · [Conditional writes](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/perform-conditional-operations-using-web-api).

[Microsoft guidance for single-tenant Dataverse applications](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/use-single-tenant-server-server-authentication) · [Key Vault references for Azure Functions](https://learn.microsoft.com/en-us/azure/app-service/app-service-key-vault-references).
