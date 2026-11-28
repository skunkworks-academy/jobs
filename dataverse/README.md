# Academy Jobs in Dynamics 365

The Jobs directory runs on GitHub Pages. Its sign-in button opens the Academy Microsoft sign-in at `https://portal.skunkworksacademy.com/?workspace=jobs`. The private dashboards, authorised Azure Functions and Skunkie integration live in [the portal repository](https://github.com/skunkworks-academy/portal). The confirmed Dynamics environment is `https://sw.crm14.dynamics.com`.

## Set up the schema

Use a Power Platform customiser account in the correct directory. Install `python -m pip install -r dataverse/requirements.txt`, sign in with Azure CLI and supply the unique name of your existing Skunkworks publisher. An existing unmanaged solution can be selected with `--solution`. The script discovers its actual prefix.

```sh
python dataverse/provision.py --publisher PUBLISHER_UNIQUE_NAME
python dataverse/provision.py --publisher PUBLISHER_UNIQUE_NAME --apply
python dataverse/provision.py --solution SkunkworksAcademyJobs
```

The final read verifies table fields and lookup targets. Export the resulting solution for your normal Power Platform release process. Provisioning creates metadata only. Evaluate retention and access policies for the candidate and application tables with the HR data owner.

| Table | Purpose |
| --- | --- |
| JobProfile | Candidate-selected name, contact email, location, target role and timestamped storage agreement |
| JobVacancy | Published job title, employer, location, role description and open or closed status |
| JobEntry | Candidate-owned activity, source, stage, next action and optional follow-up date. An Academy submission also references its vacancy and records the name and email the candidate agreed to share. |

## Connect the Azure Function

1. Add the Function’s managed identity to this Dynamics environment as an application user. Assign a custom security role limited to these three tables. Grant Read, Create and Write and the Append and Append To privileges required for the two lookups. Use organisation-level access on those tables if recruitment staff will also edit rows directly in Dynamics. Exclude deletion, administrative privileges and unrelated tables.
2. In the portal repository’s production environment variables, set `JOBS_DATAVERSE_URL` to the confirmed origin and `JOBS_DATAVERSE_PREFIX` to the printed publisher prefix. The Azure deployment passes these settings to the Function App. Its system-assigned identity requests the Dataverse access token.
3. Enable the `Jobs.Recruiter` user app role on the existing Academy Entra registration and assign it to the authorised HR group. The portal repository includes the role in its desired-state configuration. Candidate accounts can use the existing personal or work/school sign-in.
4. Publish the portal API and web client before publishing the Jobs entry. Sign in with two test candidates and one recruiter. Save one private tracker entry and submit one test application. Verify that each candidate sees only their own records, that HR sees only the submitted application, that closing a vacancy prevents new submissions, and that sign-out clears the workspace.

External services open only when selected. Candidate profiles stay in Dynamics. Skunkie's career guide answers typed questions on the candidate's device. Eligible accounts can switch to Azure AI chat. Sending in that mode shares the question, recent AI chat messages and a fixed jobs page label. The local guide conversation, candidate profile, private tracker and HR records stay outside the AI context.

[Microsoft documentation for Dataverse application users](https://learn.microsoft.com/en-us/power-platform/admin/manage-application-users) · [Dataverse Python SDK metadata](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/sdk-python/metadata) · [Conditional writes](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/perform-conditional-operations-using-web-api).
