# Hosting SafeBite on Azure

```text
Browser ──> Static Web Apps (React)
   │
   └──────> Container Apps (Express) ──> Azure Database for PostgreSQL
                     │
                     └──> Open Food Facts

GitHub Actions: test ─> build image ─> GitHub Container Registry ─> deploy
```

| Part | Service | Free allowance |
|---|---|---|
| Web app | Static Web Apps, Free plan | Hosting and HTTPS |
| Backend | Container Apps, scales to zero | 180,000 vCPU-seconds a month, about 200 active hours at 0.25 vCPU |
| Database | Azure Database for PostgreSQL, Flexible Server | 750 hours a month of one B1ms server and 32 GB, **for 12 months** |

There are no stored passwords. The backend and GitHub Actions each sign in with a
managed identity.

## Set up

1. **Get an Azure account.** Students: use
   [Azure for Students](https://azure.microsoft.com/free/students), not *Azure for
   Students Starter*.
2. **Publish the backend image.** Merge to `main` and wait for the **CI** workflow.
   Then open your GitHub profile > **Packages** > `safebite-server` > **Package
   settings** > **Change visibility** > **Public**. GitHub does not allow changing
   it back. The image holds only the code already in this public repository.
3. **Create the Azure resources.** Open [Azure Cloud Shell](https://shell.azure.com),
   choose **Bash**, and run:
   ```bash
   git clone https://github.com/jennli26/safebite && cd safebite
   ./infra/setup.sh
   ```
   If you have more than one subscription, run `SUBSCRIPTION=<id> ./infra/setup.sh`.
4. **Add the GitHub variables** the script prints, then run the workflow.

The database goes in `northcentralus` and everything else in `westus2`. To change
that, set `DB_LOCATION`, `LOCATION` or `WEB_LOCATION` when running the script.

Later pushes to `main` deploy by themselves once the tests pass.

For the mobile app, set `EXPO_PUBLIC_API_BASE` to the `API_URL` value plus `/api`.

## Good to know

- **Slow first visit.** After a quiet period the backend needs a little time to start.
  Open the site shortly before showing it to someone.
- **The database is free for 12 months, then billed.** The time normally runs from when
  the Azure account was opened. Set a reminder for month 10 and a budget alert in
  **Cost Management**. Creating a second PostgreSQL server, or a larger one, is billed
  straight away.
- **Backend costs.** It runs one small instance at most, but it can go past the free
  grant if the site is busy all month.
- **Moving the database.** For another PostgreSQL host, such as Neon, change
  `DATABASE_URL` on the `safebite-api` container app and store it there as a secret,
  since it will contain a password. For something else, such as Cosmos DB, rewrite
  `server/store.ts`.
- **More admins.** Add their Entra object IDs, separated by commas, to
  `ADMIN_OBJECT_IDS` on the `safebite-api` container app.
- **Remove everything.** `az group delete --name safebite`, then delete the
  **SafeBite Admin** app registration in Microsoft Entra ID.

## If something fails

| Message | What to do |
|---|---|
| `RequestDisallowedByAzure` or a region error | Student subscriptions limit regions. In the portal, open **Policy** > **Assignments** to see the allowed ones, run `az group delete --name safebite`, then run `LOCATION=<region> WEB_LOCATION=<region> DB_LOCATION=<region> ./infra/setup.sh`. |
| Couldn't register the sign-in app | Your school restricts this. The site works, but the admin page stays closed. |
| `No matching federated identity record found` | Compare the subject in the error with the `github-0` and `github-1` credentials on the `safebite-deploy-…` identity. |
| `password authentication failed` or `permission denied for schema public` in the backend log | Run `./infra/setup.sh` again to restore the backend's database access. |
