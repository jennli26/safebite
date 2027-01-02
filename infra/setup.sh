#!/usr/bin/env bash
# Creates SafeBite's Azure resources. Run it in Azure Cloud Shell (Bash); see
# docs/azure.md. It is safe to run again.
#
# Optional settings (SUBSCRIPTION is the name or ID to use, if you have several):
#   SUBSCRIPTION=... ./infra/setup.sh
#   LOCATION=eastus2 WEB_LOCATION=eastus2 DB_LOCATION=eastus2 \
#     GITHUB_REPO=owner/name ./infra/setup.sh
set -euo pipefail

GITHUB_REPO="${GITHUB_REPO:-jennli26/safebite}"
RESOURCE_GROUP="${RESOURCE_GROUP:-safebite}"
LOCATION="${LOCATION:-westus2}"
WEB_LOCATION="${WEB_LOCATION:-westus2}"
DB_LOCATION="${DB_LOCATION:-northcentralus}"
SIGN_IN_APP_NAME="SafeBite Admin"
GRAPH="https://graph.microsoft.com/v1.0"

cd "$(dirname "$0")/.."
say() { printf '\n==> %s\n' "$*"; }
fail() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }

say "Checking your Azure account"
[ -z "${SUBSCRIPTION:-}" ] || az account set --subscription "$SUBSCRIPTION"
TENANT_ID=$(az account show --query tenantId -o tsv)
SUBSCRIPTION_ID=$(az account show --query id -o tsv)
echo "Subscription: $(az account show --query name -o tsv)"
USER_ID=$(az ad signed-in-user show --query id -o tsv)
USER_LOGIN=$(az ad signed-in-user show --query userPrincipalName -o tsv)

say "Checking the GitHub repository and backend image"
IMAGE_REPO="$(echo "$GITHUB_REPO" | tr '[:upper:]' '[:lower:]')-server"
IMAGE="ghcr.io/${IMAGE_REPO}:latest"
PULL_TOKEN=$(curl -fsSL "https://ghcr.io/token?scope=repository:${IMAGE_REPO}:pull" 2>/dev/null | jq -r '.token // empty') || true
curl -fsSL -o /dev/null -H "Authorization: Bearer ${PULL_TOKEN:-none}" \
  -H "Accept: application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json" \
  "https://ghcr.io/v2/${IMAGE_REPO}/manifests/latest" 2>/dev/null ||
  fail "Azure can't download ${IMAGE}. Wait for the GitHub Actions run on main to finish, then make the package public (docs/azure.md, step 2)."

# GitHub identifies newer repositories by number as well as by name, so accept
# either form. https://learn.microsoft.com/entra/workload-id/workload-identities-github-immutable-subjects
REPO_JSON=$(curl -fsSL "https://api.github.com/repos/${GITHUB_REPO}") || fail "Can't read github.com/${GITHUB_REPO}. Is it public?"
OWNER=$(jq -r .owner.login <<<"$REPO_JSON"); OWNER_ID=$(jq -r .owner.id <<<"$REPO_JSON")
NAME=$(jq -r .name <<<"$REPO_JSON"); REPO_ID=$(jq -r .id <<<"$REPO_JSON")
SUBJECTS=$(jq -cn --arg a "repo:${OWNER}/${NAME}:ref:refs/heads/main" \
  --arg b "repo:${OWNER}@${OWNER_ID}/${NAME}@${REPO_ID}:ref:refs/heads/main" '[$a, $b]')

say "Setting up admin sign-in"
# Some school directories don't let students register apps. SafeBite still works
# without this; the admin page just stays closed.
SIGN_IN_APP_ID=$(az ad app list --filter "displayName eq '${SIGN_IN_APP_NAME}'" --query '[0].appId' -o tsv 2>/dev/null) || true
if [ -z "$SIGN_IN_APP_ID" ]; then
  SIGN_IN_APP_ID=$(az ad app create --display-name "$SIGN_IN_APP_NAME" --sign-in-audience AzureADMyOrg --query appId -o tsv) || true
fi
[ -n "$SIGN_IN_APP_ID" ] || echo "WARNING: couldn't register the sign-in app, so admin access stays closed."

say "Creating Azure resources (about 10 to 15 minutes)"
for provider in Microsoft.App Microsoft.DBforPostgreSQL Microsoft.Web Microsoft.ManagedIdentity; do
  az provider register --namespace "$provider" --wait
done
az group create --name "$RESOURCE_GROUP" --location "$LOCATION" -o none
# When run again, keep the version that is already deployed.
CURRENT_IMAGE=$(az resource show --resource-group "$RESOURCE_GROUP" --name safebite-api \
  --resource-type Microsoft.App/containerApps --query 'properties.template.containers[0].image' -o tsv 2>/dev/null) || true
OUT=$(az deployment group create --resource-group "$RESOURCE_GROUP" --name safebite \
  --template-file infra/main.bicep --query properties.outputs -o json --parameters \
  location="$LOCATION" webLocation="$WEB_LOCATION" databaseLocation="$DB_LOCATION" image="${CURRENT_IMAGE:-$IMAGE}" \
  databaseAdminLogin="$USER_LOGIN" databaseAdminObjectId="$USER_ID" \
  entraClientId="$SIGN_IN_APP_ID" adminObjectIds="$USER_ID" githubSubjects="$SUBJECTS")
output() { jq -r ".$1.value" <<<"$OUT"; }
WEB_URL=$(output webUrl)

say "Giving the backend access to its database"
APP_USER=$(output appIdentityName)
export PGHOST PGUSER="$USER_LOGIN" PGPASSWORD PGSSLMODE=require
PGHOST=$(output databaseHost)
PGPASSWORD=$(az account get-access-token --resource-type oss-rdbms --query accessToken -o tsv)
# A new database administrator can take a few minutes to be recognized.
for attempt in {1..20}; do
  psql -d postgres -qtAc 'SELECT 1' >/dev/null 2>"/tmp/safebite-psql.log" && break
  [ "$attempt" -lt 20 ] || fail "Couldn't sign in to the database: $(cat /tmp/safebite-psql.log)
Wait a few minutes and run this script again."
  sleep 15
done
psql -d postgres -qtA -v ON_ERROR_STOP=1 -v app="$APP_USER" -v oid="$(output appIdentityObjectId)" >/dev/null <<'SQL'
SELECT pgaadauth_create_principal_with_oid(:'app', :'oid', 'service', false, false)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app');
SQL
# The backend creates its own tables, and so owns them.
psql -d "$(output databaseName)" -q -v ON_ERROR_STOP=1 -v app="$APP_USER" <<'SQL'
GRANT USAGE, CREATE ON SCHEMA public TO :"app";
SQL
unset PGPASSWORD

if [ -n "$SIGN_IN_APP_ID" ]; then
  say "Connecting admin sign-in to ${WEB_URL}"
  OBJECT_ID=$(az ad app show --id "$SIGN_IN_APP_ID" --query id -o tsv)
  SCOPE_ID=$(az ad app show --id "$SIGN_IN_APP_ID" --query "api.oauth2PermissionScopes[?value=='Admin.Access'] | [0].id" -o tsv)
  SCOPE_ID="${SCOPE_ID:-$(cat /proc/sys/kernel/random/uuid)}"
  BODY=$(jq -n --arg app "$SIGN_IN_APP_ID" --arg scope "$SCOPE_ID" --arg web "$WEB_URL" '{
    identifierUris: ["api://\($app)"],
    spa: { redirectUris: ["\($web)/admin", "http://localhost:5173/admin"] },
    api: {
      requestedAccessTokenVersion: 2,
      oauth2PermissionScopes: [{
        id: $scope, value: "Admin.Access", type: "User", isEnabled: true,
        adminConsentDisplayName: "Manage SafeBite",
        adminConsentDescription: "Edit the SafeBite allergen dictionary.",
        userConsentDisplayName: "Manage SafeBite",
        userConsentDescription: "Edit the SafeBite allergen dictionary."
      }]
    }
  }')
  az rest --method PATCH --url "${GRAPH}/applications/${OBJECT_ID}" --headers Content-Type=application/json --body "$BODY"
  # The scope has to exist before the web app can be approved to use it.
  PREAUTH=$(jq -c --arg app "$SIGN_IN_APP_ID" --arg scope "$SCOPE_ID" \
    '{api: (.api + {preAuthorizedApplications: [{appId: $app, delegatedPermissionIds: [$scope]}]})}' <<<"$BODY")
  az rest --method PATCH --url "${GRAPH}/applications/${OBJECT_ID}" --headers Content-Type=application/json --body "$PREAUTH"
  az ad sp show --id "$SIGN_IN_APP_ID" -o none 2>/dev/null || az ad sp create --id "$SIGN_IN_APP_ID" -o none
fi

declare -A VARS=(
  [AZURE_CLIENT_ID]="$(output deployClientId)"
  [AZURE_TENANT_ID]="$TENANT_ID"
  [AZURE_SUBSCRIPTION_ID]="$SUBSCRIPTION_ID"
  [AZURE_RESOURCE_GROUP]="$RESOURCE_GROUP"
  [API_URL]="$(output apiUrl)"
  [WEB_URL]="$WEB_URL"
  [ENTRA_CLIENT_ID]="$SIGN_IN_APP_ID"
)

cat <<TEXT

Azure is ready. One step is left.

Add these in GitHub: Settings > Secrets and variables > Actions > Variables.
They are identifiers, not secrets.

TEXT
for name in AZURE_CLIENT_ID AZURE_TENANT_ID AZURE_SUBSCRIPTION_ID AZURE_RESOURCE_GROUP API_URL WEB_URL ENTRA_CLIENT_ID; do
  [ -z "${VARS[$name]}" ] || printf '  %-22s %s\n' "$name" "${VARS[$name]}"
done
cat <<TEXT

Then open Actions > CI > Run workflow (branch: main).

SafeBite will be at ${WEB_URL}
TEXT
