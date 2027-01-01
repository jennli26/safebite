# Hosting SafeBite on Azure

```text
Browser ──> Static Web Apps (React)
   │
   └──────> Container Apps (Express) ──> Azure SQL Database
                     │
                     └──> Open Food Facts

GitHub Actions: test ─> build image ─> GitHub Container Registry ─> deploy
```

| Part | Service | Free allowance |
|---|---|---|
| Web app | Static Web Apps, Free plan | Hosting and HTTPS |
| Backend | Container Apps, scales to zero | 180,000 vCPU-seconds a month, about 200 active hours at 0.25 vCPU |
| Database | Azure SQL free offer | 100,000 vCore-seconds and 32 GB a month |

There are no stored passwords. The backend and GitHub Actions each sign in with a
managed identity.

## Set up

1. **Get an Azure account.** Students: use
   [Azure for Students](https://azure.microsoft.com/free/students), not *Azure for
   Students Starter*, which does not work with the free database.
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
4. **Follow the two steps the script prints:** run a short SQL command in the portal,
   then add the GitHub variables and run the workflow.

Later pushes to `main` deploy by themselves once the tests pass.

For the mobile app, set `EXPO_PUBLIC_API_BASE` to the `API_URL` value plus `/api`.

## Good to know

- **Slow first visit.** After a quiet period the backend and database need up to
  a minute or two to wake. Open the site shortly before showing it to someone.
- **Costs.** The database pauses until next month if it uses its free amount; it does
  not bill. The backend runs one small instance at most, but it can go past the free
  grant if the site is busy all month. Check **Cost Management** in the portal now
  and then.
- **More admins.** Add their Entra object IDs, separated by commas, to
  `ADMIN_OBJECT_IDS` on the `safebite-api` container app.
- **Remove everything.** `az group delete --name safebite`, then delete the
  **SafeBite Admin** app registration in Microsoft Entra ID.

## If something fails

| Message | What to do |
|---|---|
| `RequestDisallowedByAzure` or a region error | Student subscriptions limit regions. In the portal, open **Policy** > **Assignments** to see the allowed ones, run `az group delete --name safebite`, then run `LOCATION=<region> WEB_LOCATION=<region> ./infra/setup.sh`. |
| Couldn't register the sign-in app | Your school restricts this. The site works, but the admin page stays closed. |
| `No matching federated identity record found` | Compare the subject in the error with the `github-0` and `github-1` credentials on the `safebite-deploy-…` identity. |
| `Login failed for user '<token-identified principal>'` in the backend log | Run the SQL command from the setup script's output. |
